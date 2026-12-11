// El contenido sigue siendo texto de la base de datos. Las líneas con viñetas
// se presentan como listas, sin interpretar ni insertar HTML del contenido.
export function ExperienceDescription({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { blocks.push({ list: false, lines: [] }); continue; }
    const list = /^[•●▪✓✔✅]|^[-*]\s/.test(line);
    const content = list ? line.replace(/^(?:[•●▪✓✔✅]\s*|[-*]\s+)/, '') : line;
    const previous = blocks.at(-1);
    if (list && previous?.list) previous.lines.push(content);
    else blocks.push({ list, lines: [content] });
  }
  return <div className="experience-description">{blocks.filter(block => block.lines.length).map((block, index) =>
    block.list ? <ul key={index}>{block.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
      : <p key={index}>{block.lines[0]}</p>,
  )}</div>;
}
