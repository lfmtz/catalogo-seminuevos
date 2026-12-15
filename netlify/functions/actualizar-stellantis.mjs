import { actualizarStellantis } from "../lib/inventario-stellantis.mjs";

export default async () => {
  try {
    const resultado = await actualizarStellantis();
    console.info("Actualización diaria de Stellantis:", resultado);
  } catch (error) {
    console.error("Falló la actualización diaria de Stellantis:", error.message);
    return new Response(null, { status: 502 });
  }
  return new Response(null, { status: 204 });
};

export const config = { schedule: "0 13 * * *" };
