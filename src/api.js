export async function request(path = "", method = "GET", body) {
  if (import.meta.env.MODE === "pages") {
    const download = path.endsWith("/dist");
    const response = await fetch(
      download ? "./" + path.split("/")[0] + "-build.zip" : "./projects.json",
    );
    if (!response.ok) throw Error("Could not load gallery files.");
    return download ? response.blob() : response.json();
  }
  const res = await fetch("/api/" + path, {
    method,
    body,
    headers: { "x-mini-hub": "1" },
  });
  if (!res.ok) throw Error((await res.json()).error);
  return path.endsWith("/dist") ? res.blob() : res.json();
}
