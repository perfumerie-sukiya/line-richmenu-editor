// @ts-check
// next.config.js

import withPWA from "next-pwa";

export default withPWA({
  dest: "public",
  // Next.js emits this internal manifest without a public URL.
  buildExcludes: [/^dynamic-css-manifest\.json$/]
})({
  output: process.env.LINE_EDITOR_STATIC_EXPORT === "1" ? "export" : undefined
});
