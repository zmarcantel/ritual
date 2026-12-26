import { once } from "node:events";
import { createServer, request as httpRequest } from "node:http";
import { connect, type AddressInfo } from "node:net";
import type { Duplex } from "node:stream";

const NOT_HERE = "HTTP/1.1 502 Bad Gateway\r\n\r\n";

/**
 * The network that the browser is on: a proxy that knows some hosts, and where they really are. There's nothing else on it,
 * so a test can never reach something real, such as a Decaid that happens to be running on this computer.
 */
export async function startNetwork(hosts: ReadonlyMap<string, string>) {
  const open = new Set<Duplex>();
  const keep = (socket: Duplex) => {
    open.add(socket);
    // The other end can hang up at any time. That's for the page to deal with.
    socket.on("error", () => socket.destroy()).on("close", () => open.delete(socket));
  };

  const server = createServer((request, response) => {
    const { host: name, pathname, search } = new URL(request.url ?? "/", "http://nowhere");
    const host = hosts.get(name);
    if (!host) return void response.writeHead(502).end(`${name} isn't on this network.`);
    const { method, headers } = request;
    const onward = httpRequest(`http://${host}${pathname}${search}`, { method, headers: { ...headers, host } });
    onward.on("response", (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    });
    onward.on("error", () => response.destroy());
    request.pipe(onward);
  });
  server.on("connection", keep);
  /** Joins the browser to a host, which gets `first`. From then on, all that either says goes to the other. */
  const join = (socket: Duplex, host: string, first: Buffer, onOpen = () => {}) => {
    const { hostname, port } = new URL(`http://${host}`);
    const onward = connect(Number(port), hostname, () => {
      onOpen();
      onward.write(first);
      socket.pipe(onward).pipe(socket);
    });
    keep(onward);
    onward.on("close", () => socket.destroy());
    socket.on("close", () => onward.destroy());
  };
  // For a WebSocket, Chromium asks for a direct line first.
  server.on("connect", (request, socket: Duplex, head: Buffer) => {
    const host = hosts.get(request.url ?? "");
    if (!host) return void socket.end(NOT_HERE);
    join(socket, host, head, () => socket.write("HTTP/1.1 200 Connection Established\r\n\r\n"));
  });
  // Safari's engine asks for the WebSocket itself. That's passed on as it came, but for the address.
  server.on("upgrade", ({ url = "/", rawHeaders }, socket: Duplex, head: Buffer) => {
    const { host: name, pathname, search } = new URL(url, "http://nowhere");
    const host = hosts.get(name);
    if (!host) return void socket.end(NOT_HERE);
    const headers = rawHeaders.map((text, index) => text + (index % 2 === 0 ? ": " : "\r\n")).join("");
    join(socket, host, Buffer.concat([Buffer.from(`GET ${pathname}${search} HTTP/1.1\r\n${headers}\r\n`), head]));
  });

  await once(server.listen(0, "127.0.0.1"), "listening");
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    async close() {
      const closed = once(server, "close");
      server.close();
      for (const socket of open) socket.destroy();
      await closed;
    },
  };
}
