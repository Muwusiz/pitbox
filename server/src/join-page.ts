/**
 * The page an invite link opens. Chat apps make web links tappable but not
 * pitbox:// ones, so this page passes the invite on to the app. The code comes
 * after the #, which browsers never send to the server.
 */
const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta property="og:title" content="Join my garage in Pitbox">
<title>Join a garage in Pitbox</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; padding: 25vh 24px 24px; background: #000; color: #fff; font: 17px/1.4 -apple-system, system-ui, sans-serif; text-align: center; }
  h1 { font-size: 28px; }
  p { color: #98989f; }
  a { display: inline-block; margin: 16px 0; padding: 14px 28px; border-radius: 999px; background: #0a84ff; color: #fff; font-weight: 600; text-decoration: none; }
  [hidden] { display: none; }
</style>
</head>
<body>
<h1>Join a garage</h1>
<div id="invite" hidden>
  <a id="open">Open in Pitbox</a>
  <p>You need Pitbox on this iPhone. The invite works once, for 24 hours.</p>
</div>
<p id="broken">This invite link is incomplete. Ask for a new one.</p>
<script>
  const code = location.hash.slice(1);
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.[0-9a-f]{32}$/.test(code)) {
    const link = 'pitbox://join?code=' + code;
    document.getElementById('open').href = link;
    document.getElementById('invite').hidden = false;
    document.getElementById('broken').hidden = true;
    location.href = link;
  }
</script>
</body>
</html>
`;

export function joinPage(): Response {
  return new Response(PAGE, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      'Referrer-Policy': 'no-referrer',
    },
  });
}
