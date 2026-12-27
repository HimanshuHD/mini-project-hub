export async function request(path = "", method = "GET", body) {
  const res = await fetch("/api/" + path, {
    method,
    body,
    headers: { "x-mini-hub": "1" },
  });
  if (!res.ok) throw Error((await res.json()).error);
  return path.endsWith("/dist") ? res.blob() : res.json();
}
