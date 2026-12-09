/** Entrada y salida de ficheros en el navegador (iPhone incluido). */

/** Abre el selector del sistema. Devuelve null si se cancela. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    // En iOS Safari un input fuera del documento puede recogerse antes de disparar «change» y la elección se pierde.
    input.style.display = 'none';
    document.body.appendChild(input);
    const done = (file: File | null) => {
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => done(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => done(null), { once: true });
    input.click();
  });
}

export type Delivery = 'shared' | 'downloaded';

/**
 * Entrega un fichero al usuario: con la hoja de compartir del sistema (Web Share con archivo) si puede,
 * y si no con una descarga. Devuelve null si el usuario cancela al compartir.
 */
export async function deliverFile(file: File, title: string): Promise<Delivery | null> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  if (nav?.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return null;
      // Si compartir falla por otra causa, se cae a la descarga.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return 'downloaded';
}

/** Copia texto al portapapeles; lanza si el navegador no lo permite. */
export async function copyText(text: string): Promise<void> {
  if (!navigator.clipboard?.writeText) throw new Error('Este navegador no permite copiar al portapapeles');
  await navigator.clipboard.writeText(text);
}
