import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";

it("boots the installed styling registry without touching ImageBackground and preserves Image/View styles", () => {
  const require = createRequire(import.meta.url);
  const packageRoot = dirname(
    require.resolve("react-native-css-interop/package.json"),
  );
  const registered: unknown[] = [];
  const native = Object.fromEntries(
    [
      "Image",
      "View",
      "Pressable",
      "Switch",
      "Text",
      "TouchableHighlight",
      "TouchableOpacity",
      "TouchableWithoutFeedback",
      "ActivityIndicator",
      "StatusBar",
      "ScrollView",
      "TextInput",
      "FlatList",
      "KeyboardAvoidingView",
      "VirtualizedList",
    ].map((name) => [name, Symbol(name)]),
  );
  Object.defineProperty(native, "ImageBackground", {
    get() {
      throw new Error("Deprecated React Native export accessed.");
    },
  });
  runInNewContext(
    readFileSync(join(packageRoot, "dist/runtime/components.js"), "utf8"),
    {
      exports: {},
      require(name: string) {
        if (name === "react-native") return native;
        if (name === "./api")
          return {
            cssInterop(component: unknown) {
              registered.push(component);
            },
            remapProps(component: unknown) {
              registered.push(component);
            },
          };
        throw new Error(
          "Optional native module unavailable in this bootstrap probe.",
        );
      },
    },
  );
  expect(registered).toContain(native.Image);
  expect(registered).toContain(native.View);
});
