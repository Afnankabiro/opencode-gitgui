import { defineConfig } from "vite"

export default defineConfig({
  publicDir: false,
  build: {
    outDir: "src/dist",
    target: "es2022",
    minify: false,
    lib: { entry: "src/gui/init.ts", formats: ["cjs"], fileName: () => "init.js" },
    rollupOptions: {
      // Desktop provides these modules in the window's JavaScript runtime.
      external: ["@opencode/plugin", "@opencode/ui"],
      output: { exports: "default", interop: "default" },
    },
  },
})
