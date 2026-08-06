import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const outputDirectory = new URL("./dist/", import.meta.url);
const serverDirectory = new URL("./dist/server/", import.meta.url);
const siteDirectory = new URL("./dist/site/", import.meta.url);

// Absolute origin the static build is served from. Social scrapers do not
// resolve relative og:image paths, so the static build needs it baked in.
// The Pages workflow overrides this with the origin GitHub reports.
const siteUrl = (process.env.SITE_URL || "https://leonghouheng.github.io").replace(
  /\/+$/,
  ""
);

// ---------------------------------------------------------------------------
// Search engine indexing.
//
// false (default) keeps the noindex meta tag in the build, which asks Google
// and Bing to leave the site out of their results. The site is still publicly
// reachable by URL — this hides it from search, it does not make it private.
//
// To let the site be found, flip this to true and push. Nothing else to change.
// ---------------------------------------------------------------------------
const SEARCHABLE = false;

const searchable = process.env.SEARCHABLE
  ? process.env.SEARCHABLE === "true"
  : SEARCHABLE;

const robotsMetaPattern = /^[ \t]*<meta name="robots"[^>]*>\r?\n/m;

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(serverDirectory, { recursive: true });
await mkdir(siteDirectory, { recursive: true });

const [sourceHtml, css, socialImage] = await Promise.all([
  readFile(new URL("./index.html", import.meta.url), "utf8"),
  readFile(new URL("./styles.css", import.meta.url), "utf8"),
  readFile(new URL("./public/og-simple.png", import.meta.url)),
]);

// Fail loudly rather than shipping an indexable build by accident if the tag
// is ever edited out of index.html by hand.
if (!robotsMetaPattern.test(sourceHtml)) {
  throw new Error(
    'index.html is missing its <meta name="robots"> tag, so the SEARCHABLE ' +
      "toggle in this file cannot control indexing. Restore the tag."
  );
}

const html = searchable ? sourceHtml.replace(robotsMetaPattern, "") : sourceHtml;

const worker = `
const HTML = ${JSON.stringify(html)};
const CSS = ${JSON.stringify(css)};
const SOCIAL_IMAGE = ${JSON.stringify(socialImage.toString("base64"))};

function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function response(body, contentType, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("content-type", contentType);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  return new Response(body, { ...init, headers });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\\/+$/, "") || "/";

    if (request.method !== "GET" && request.method !== "HEAD") {
      return response("Method not allowed", "text/plain; charset=utf-8", {
        status: 405,
        headers: { allow: "GET, HEAD" },
      });
    }

    if (path === "/" || path === "/index.html") {
      const page = HTML.replaceAll(
        'content="public/og-simple.png"',
        \`content="\${url.origin}/public/og-simple.png"\`
      );
      return response(request.method === "HEAD" ? null : page, "text/html; charset=utf-8");
    }

    if (path === "/styles.css") {
      return response(request.method === "HEAD" ? null : CSS, "text/css; charset=utf-8", {
        headers: { "cache-control": "public, max-age=3600" },
      });
    }

    if (path === "/public/og-simple.png") {
      return response(
        request.method === "HEAD" ? null : decodeBase64(SOCIAL_IMAGE),
        "image/png",
        { headers: { "cache-control": "public, max-age=31536000, immutable" } }
      );
    }

    return response("Not found", "text/plain; charset=utf-8", { status: 404 });
  },
};
`.trimStart();

await writeFile(new URL("./index.js", serverDirectory), worker);

// Static build for GitHub Pages, which serves files as-is and cannot run the
// worker or set response headers.
const staticHtml = html.replaceAll(
  'content="public/og-simple.png"',
  `content="${siteUrl}/public/og-simple.png"`
);

await Promise.all([
  writeFile(new URL("./index.html", siteDirectory), staticHtml),
  writeFile(new URL("./styles.css", siteDirectory), css),
  // Stops Pages from running the output through Jekyll.
  writeFile(new URL("./.nojekyll", siteDirectory), ""),
  cp(new URL("./public/", import.meta.url), new URL("./public/", siteDirectory), {
    recursive: true,
  }),
]);

console.log("Built worker in dist/server/");
console.log(`Built static site in dist/site/ for ${siteUrl}`);
console.log(
  searchable
    ? "Search engines: INDEXABLE (noindex tag removed)"
    : "Search engines: HIDDEN (noindex tag present)"
);
