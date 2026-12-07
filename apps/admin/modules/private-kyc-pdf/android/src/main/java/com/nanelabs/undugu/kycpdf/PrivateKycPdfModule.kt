package com.nanelabs.undugu.kycpdf

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.os.ParcelFileDescriptor
import android.system.Os
import android.system.OsConstants
import android.util.Base64
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.jni.ArrayBuffer
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

private const val MAX_PDF_BYTES = 10 * 1024 * 1024
private const val MAX_PNG_BYTES = 11 * 1024 * 1024

class PrivateKycPdfModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("UvsePrivateKycPdf")

    AsyncFunction("renderPage") Coroutine { document: ArrayBuffer, page: Int ->
      val buffer = document.toDirectBuffer().duplicate()
      require(buffer.remaining() in 1..MAX_PDF_BYTES && page in 0 until MAX_PAGE_COUNT)
      val bytes = ByteArray(buffer.remaining()).also { buffer.get(it) }
      try {
        withContext(Dispatchers.IO) {
          val context = requireNotNull(appContext.reactContext).applicationContext
          renderPrivatePage(context, bytes, page)
        }
      } finally {
        bytes.fill(0)
      }
    }
  }
}

private fun unlinkedFile(context: Context, bytes: ByteArray? = null): ParcelFileDescriptor {
  val file = File.createTempFile("kyc-render-", ".tmp", context.cacheDir)
  try {
    val mode = if (bytes != null) ParcelFileDescriptor.MODE_READ_ONLY else ParcelFileDescriptor.MODE_READ_WRITE
    val descriptor = ParcelFileDescriptor.open(file, mode)
    try {
      if (bytes == null) {
        check(file.delete())
      } else {
        ParcelFileDescriptor.AutoCloseOutputStream(
          ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_WRITE_ONLY)
        ).use { output ->
          check(file.delete())
          output.write(bytes)
        }
      }
      return descriptor
    } catch (failure: Exception) {
      descriptor.close()
      throw failure
    }
  } finally {
    file.delete()
  }
}

private fun renderPrivatePage(context: Context, bytes: ByteArray, page: Int): String {
  unlinkedFile(context, bytes).use { input ->
    unlinkedFile(context).use { output ->
      val completed = CountDownLatch(1)
      val success = AtomicBoolean(false)
      val reply = Messenger(Handler(Looper.getMainLooper()) { response ->
        success.set(response.what == RENDERED)
        completed.countDown()
        true
      })
      val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName, binder: IBinder) {
          val request = Message.obtain(null, RENDER).apply {
            arg1 = page
            replyTo = reply
            data = Bundle().apply {
              putParcelable("input", input)
              putParcelable("output", output)
            }
          }
          runCatching { Messenger(binder).send(request) }.onFailure { completed.countDown() }
        }

        override fun onServiceDisconnected(name: ComponentName) = completed.countDown()
        override fun onBindingDied(name: ComponentName) = completed.countDown()
        override fun onNullBinding(name: ComponentName) = completed.countDown()
      }
      check(context.bindService(Intent(context, PrivateKycPdfService::class.java), connection, Context.BIND_AUTO_CREATE))
      try {
        check(completed.await(15, TimeUnit.SECONDS) && success.get()) { "Private PDF preview is unavailable." }
        val file = output.fileDescriptor
        val size = Os.fstat(file).st_size
        require(size in 1L..MAX_PNG_BYTES.toLong())
        Os.lseek(file, 0, OsConstants.SEEK_SET)
        val png = ByteArray(size.toInt())
        ParcelFileDescriptor.AutoCloseInputStream(ParcelFileDescriptor.dup(file)).use { stream ->
          var offset = 0
          while (offset < png.size) {
            val count = stream.read(png, offset, png.size - offset)
            check(count > 0)
            offset += count
          }
        }
        return Base64.encodeToString(png, Base64.NO_WRAP)
      } finally {
        context.unbindService(connection)
      }
    }
  }
}
