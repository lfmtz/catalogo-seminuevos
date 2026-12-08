// GET /api/foto/<nombre>.jpg → foto de un auto particular guardada en Netlify Blobs.
import { getStore } from "@netlify/blobs";

export default async (req, context) => {
  const nombre = context.params?.nombre || "";
  if (!/^[0-9a-f-]{36}\.jpg$/.test(nombre)) return new Response("No encontrada", { status: 404 });
  const foto = await getStore("fotos").get(nombre, { type: "arrayBuffer" });
  if (!foto) return new Response("No encontrada", { status: 404 });
  return new Response(foto, {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      // Cada foto tiene un nombre único que nunca cambia: se puede guardar un año.
      "Cache-Control": "public, max-age=31536000, immutable",
      "Netlify-CDN-Cache-Control": "public, durable, max-age=31536000, immutable",
    },
  });
};

export const config = { path: "/api/foto/:nombre" };
