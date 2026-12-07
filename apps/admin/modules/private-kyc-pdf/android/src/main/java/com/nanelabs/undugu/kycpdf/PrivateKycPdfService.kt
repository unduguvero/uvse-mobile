package com.nanelabs.undugu.kycpdf

import android.app.Service
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.Handler
import android.os.HandlerThread
import android.os.Message
import android.os.Messenger
import android.os.ParcelFileDescriptor
import kotlin.math.roundToInt

internal const val RENDER = 1
internal const val RENDERED = 2
internal const val FAILED = 3
internal const val MAX_PAGE_COUNT = 10
private const val MAX_SIDE = 1600

/** Renders untrusted PDF content without access to application files or credentials. */
class PrivateKycPdfService : Service() {
  private val rendererThread = HandlerThread("private-kyc-pdf").apply { start() }
  private val messenger = Messenger(Handler(rendererThread.looper) { message ->
    if (message.what != RENDER) return@Handler false
    val result = if (render(message)) RENDERED else FAILED
    runCatching { message.replyTo?.send(Message.obtain(null, result)) }
    true
  })

  override fun onBind(intent: Intent) = messenger.binder

  override fun onDestroy() {
    rendererThread.quitSafely()
    super.onDestroy()
  }

  @Suppress("DEPRECATION")
  private fun render(message: Message): Boolean {
    val input = message.data.getParcelable<ParcelFileDescriptor>("input")
    val output = message.data.getParcelable<ParcelFileDescriptor>("output")
    if (input == null || output == null) {
      input?.close()
      output?.close()
      return false
    }
    return runCatching {
      ParcelFileDescriptor.AutoCloseOutputStream(output).use { destination ->
        val renderer = try {
          PdfRenderer(input)
        } catch (failure: Exception) {
          input.close()
          throw failure
        }
        renderer.use { document ->
          require(document.pageCount in 1..MAX_PAGE_COUNT && message.arg1 in 0 until document.pageCount)
          document.openPage(message.arg1).use { page ->
            require(page.width > 0 && page.height > 0)
            val scale = MAX_SIDE.toDouble() / maxOf(page.width, page.height)
            val width = (page.width * scale).roundToInt().coerceAtLeast(1)
            val height = (page.height * scale).roundToInt().coerceAtLeast(1)
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            try {
              bitmap.eraseColor(Color.WHITE)
              page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
              check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, destination))
            } finally {
              bitmap.recycle()
            }
          }
        }
      }
    }.isSuccess
  }
}
