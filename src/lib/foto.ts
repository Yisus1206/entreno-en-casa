import Anthropic from '@anthropic-ai/sdk';
import { plantilla, plantillaComoTexto, type AlimentoEstimado } from './comidas';

export interface Estimacion {
  alimentos: AlimentoEstimado[];
  kcal: number;
  proteina: number;
  confianza: 'alta' | 'media' | 'baja';
  /** Id de la comida de la plantilla que más se parece, o "ninguna". */
  encajaCon: string;
  comentario: string;
}

/** Reduce la foto para que el envío sea rápido y barato. Devuelve base64 JPEG (sin prefijo) y una miniatura. */
export async function prepararFoto(archivo: File): Promise<{ base64: string; miniatura: string; vista: string }> {
  const img = await createImageBitmap(archivo);
  const escalar = (max: number, calidad: number) => {
    const f = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * f);
    c.height = Math.round(img.height * f);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', calidad);
  };
  const vista = escalar(1280, 0.82);
  const miniatura = escalar(160, 0.6);
  img.close();
  return { base64: vista.split(',')[1], miniatura, vista };
}

const ESQUEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['alimentos', 'kcal', 'proteina', 'confianza', 'encajaCon', 'comentario'],
  properties: {
    alimentos: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['nombre', 'cantidad', 'kcal', 'proteina'],
        properties: {
          nombre: { type: 'string', description: 'Alimento en español' },
          cantidad: { type: 'string', description: 'Porción estimada, p. ej. "150 g" o "1 taza"' },
          kcal: { type: 'integer' },
          proteina: { type: 'integer', description: 'Gramos de proteína' }
        }
      }
    },
    kcal: { type: 'integer', description: 'Total del plato' },
    proteina: { type: 'integer', description: 'Total de proteína en gramos' },
    confianza: { type: 'string', enum: ['alta', 'media', 'baja'] },
    encajaCon: { type: 'string', enum: [...plantilla.map(p => p.id), 'ninguna'] },
    comentario: { type: 'string', description: 'Una o dos frases en español sencillo comparando con la plantilla' }
  }
} as const;

const SISTEMA = `Eres un nutricionista que estima calorías y proteína a partir de fotos de comida, para una persona en Lima (Perú) que hace recomposición corporal.
Identifica cada alimento visible, estima su porción con referencias del plato y los cubiertos, y calcula kcal y proteína con valores típicos de alimentos peruanos caseros.
Si algo no se ve bien (aceite, salsas, lo que hay debajo), asume una cantidad razonable y baja la confianza.
Esta es su plantilla diaria de comidas:
${plantillaComoTexto()}
En "encajaCon" indica qué comida de la plantilla se parece más al plato (o "ninguna"). En "comentario", di si está por encima o por debajo de esa comida en kcal y proteína, en una o dos frases.`;

export class ErrorFoto extends Error {}

export async function analizarFoto(apiKey: string, base64: string, nota: string): Promise<Estimacion> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  try {
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA } },
      system: SISTEMA,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
          { type: 'text', text: nota.trim() ? `Nota sobre el plato: ${nota.trim()}` : 'Estima este plato.' }
        ]
      }]
    });
    if (r.stop_reason === 'refusal') throw new ErrorFoto('Claude no pudo analizar esta foto. Regístrala a mano.');
    const texto = r.content.find(b => b.type === 'text');
    if (!texto || texto.type !== 'text') throw new ErrorFoto('La respuesta llegó vacía. Intenta de nuevo.');
    return JSON.parse(texto.text) as Estimacion;
  } catch (e) {
    if (e instanceof ErrorFoto) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new ErrorFoto('La API key no es válida. Revísala en Ajustes.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new ErrorFoto('Tu API key no tiene permiso para este modelo.');
    if (e instanceof Anthropic.RateLimitError) throw new ErrorFoto('Demasiadas solicitudes o sin saldo. Espera un momento o revisa tu saldo en la consola de Anthropic.');
    if (e instanceof Anthropic.BadRequestError) throw new ErrorFoto('No se pudo analizar: ' + e.message);
    if (e instanceof Anthropic.APIConnectionError) throw new ErrorFoto('Sin conexión a internet. El análisis de fotos necesita internet.');
    if (e instanceof Anthropic.APIError) throw new ErrorFoto(`Error del servicio (${e.status}). Intenta de nuevo.`);
    throw new ErrorFoto('No se pudo leer la respuesta. Intenta de nuevo.');
  }
}
