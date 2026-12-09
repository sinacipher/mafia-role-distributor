// Preserve old bookmarked/installed icon URLs without serving the full-size banner.
export function GET(request: Request) {
  return Response.redirect(new URL("/fox-icon.png", request.url), 307);
}
