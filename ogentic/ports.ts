// Keep Playwright separate from a running developer table. Bind only to loopback.
export function ports(fallback: number) {
  const web = Number(process.env.GAMBIT_LOCAL_PORT ?? fallback);
  if (!Number.isInteger(web) || web < 1024 || web > 65534) throw Error("Invalid local port pair");
  return {web,origin:"http://127.0.0.1:"+web,apiOrigin:"http://127.0.0.1:"+(web+1)};
}
