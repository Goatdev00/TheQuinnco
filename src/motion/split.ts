/**
 * Parte un titular sin cambiar cómo se ve. Lee los renglones que el navegador ya armó
 * y los deja fijos, así que ninguna palabra se mueve al partir ni al volver a unir.
 */
interface Split {
  pieces: HTMLElement[];
  restore: () => void;
}

const span = (className: string, content: string | Node) => {
  const element = document.createElement('span');
  element.className = className;
  element.append(content);
  return element;
};

const replace = (title: HTMLElement, nodes: Node[]): (() => void) => {
  const original = [...title.childNodes];
  title.replaceChildren(...nodes);
  return () => title.replaceChildren(...original);
};

/** Solo para titulares de texto corrido, que son todos los que llevan `data-titular`. */
export function toLines(title: HTMLElement): Split | null {
  const node = title.firstChild;
  if (!(node instanceof Text) || title.childNodes.length > 1) return null;
  const lines: string[] = [];
  let bottom = -Infinity;
  const range = document.createRange();
  // Corta en espacios normales: el espacio duro mantiene unidas sus palabras.
  for (const { 0: word, index } of node.data.matchAll(/[^ \n\t\r]+/g)) {
    range.setStart(node, index);
    range.setEnd(node, index + word.length);
    const box = range.getBoundingClientRect();
    if (box.top + box.height / 2 > bottom) {
      lines.push(word);
      bottom = box.bottom;
    } else lines[lines.length - 1] += ` ${word}`;
  }
  const pieces = lines.map((line) => span('renglon-texto', `${line} `));
  return {
    pieces,
    restore: replace(
      title,
      pieces.map((piece) => span('renglon', piece)),
    ),
  };
}

export function toLetters(word: HTMLElement): Split {
  const pieces = [...(word.textContent ?? '').trim()].map((letter) => span('letra-suelta', letter));
  return { pieces, restore: replace(word, pieces) };
}
