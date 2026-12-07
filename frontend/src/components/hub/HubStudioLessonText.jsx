function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part,index)=>part.startsWith('**')?<strong key={index}>{part.slice(2,-2)}</strong>:part);
}

export default function HubStudioLessonText({ text }) {
  return <div className="hub-studio-lesson-body">
    {(text||'').split(/\n\s*\n/).filter(Boolean).map((block,index)=>{
      const lines=block.split('\n');
      if(lines.every(line=>/^[-*] /.test(line)))return <ul key={index}>{lines.map((line,lineIndex)=><li key={lineIndex}>{inline(line.slice(2))}</li>)}</ul>;
      if(lines.length===1&&/^#{1,3} /.test(block))return <h4 key={index}>{inline(block.replace(/^#{1,3} /,''))}</h4>;
      return <p key={index}>{inline(block)}</p>;
    })}
  </div>;
}
