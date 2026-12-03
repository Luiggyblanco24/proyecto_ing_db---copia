// Solo se crean elementos de texto. El contenido del modelo nunca se interpreta como HTML.
export function presentarRespuesta(contenedor, texto) {
  contenedor.replaceChildren();
  contenedor.classList.add('respuesta-sutens');
  let lista;
  for (const linea of texto.split(/\r?\n/).map((valor) => valor.trim())) {
    if (!linea) { lista = null; continue; }
    const item = linea.match(/^(?:([-*•])|(\d+)[.)])\s+(.+)$/);
    const titulo = linea.match(/^(#{1,6})\s+(.+)$/) || linea.match(/^(\*\*)([^*]+)\*\*$/);
    const nodo = document.createElement(item ? 'li' : titulo ? (titulo[1].length <= 2 ? 'h3' : 'h4') : 'p');
    if (item) {
      const tipo = item[2] ? 'ol' : 'ul';
      if (lista?.localName !== tipo) {
        lista = document.createElement(tipo);
        if (item[2]) lista.start = Number(item[2]);
        contenedor.append(lista);
      }
      lista.append(nodo);
    } else {
      lista = null;
      contenedor.append(nodo);
    }
    const contenido = item?.[3] || titulo?.[2] || linea;
    for (const parte of contenido.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)) {
      if (parte.startsWith('*') && parte.endsWith('*') && parte.length > 2) {
        const negrita = parte.startsWith('**');
        const elemento = document.createElement(negrita ? 'strong' : 'em');
        elemento.textContent = parte.slice(negrita ? 2 : 1, negrita ? -2 : -1);
        nodo.append(elemento);
      } else nodo.append(document.createTextNode(parte));
    }
  }
}
