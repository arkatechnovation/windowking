export type Client = { id: string; name: string; logo: string };
export type PublicClient = Pick<Client, "id" | "logo">;
export type ClientSettings = { clients: Client[]; revision: number };
export const MAX_CLIENTS = 200;
export const DEFAULT_CLIENTS: Client[] = [
  { id: "client-1", name: "Window King", logo: "/windowking.png" },
  { id: "client-2", name: "Window King Private Limited", logo: "/windowking.png" },
  { id: "client-3", name: "uPVC Glass Windows", logo: "/windowking.png" },
  { id: "client-4", name: "Puri Odisha", logo: "/windowking.png" },
  { id: "client-5", name: "Quality Products", logo: "/windowking.png" },
];
export const publicClients = (clients: Client[]): PublicClient[] => clients.map(({ id, logo }) => ({ id, logo }));
export const DEFAULT_CLIENT_LOGOS = publicClients(DEFAULT_CLIENTS);

export function validateClients(value: unknown): Client[] {
  if (!Array.isArray(value) || value.length > MAX_CLIENTS) throw new Error(`Use at most ${MAX_CLIENTS} clients.`);
  const ids = new Set<string>();
  return value.map((client) => {
    if (!client || typeof client !== "object" || Object.keys(client).some((key) => !["id", "name", "logo"].includes(key))) throw new Error("Invalid client fields.");
    const { id, name, logo } = client;
    if (typeof id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(id) || ids.has(id)) throw new Error("Each client must have a unique ID.");
    if (typeof name !== "string" || !name.trim() || name.length > 120) throw new Error("Enter a client name of up to 120 characters.");
    if (typeof logo !== "string" || (logo !== "/windowking.png" && !/^\/api\/clients\/logos\/[a-f0-9]{24}$/.test(logo))) throw new Error("Upload a client logo before saving.");
    ids.add(id);
    return { id, name: name.trim(), logo };
  });
}
