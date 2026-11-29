"use strict";

function readQuestionText(pages, bank, count) {
  const fragments = [];
  const markers = [];
  const legacyUsp=bank==="USP-2023";
  const legacyUnesp=bank==="UNESP-2023";
  if(legacyUnesp)bank="UNESP";
  let length = 0;
  for (const content of pages) {
    const items = content.items.filter(item=>item.str!==undefined && item.transform[5]>30 &&
      (!bank.startsWith("USP") || item.transform[5]<805));
    let columns = bank==="UNESP" ?
      [items.filter(item=>item.transform[4]<295),items.filter(item=>item.transform[4]>=295)] : [items];
    if (legacyUnesp) {
      // The full-width questions 81 and 96 sit above the two columns.
      const heading=items.find(item=>["81","96"].includes(item.str)&&Math.round(item.transform[4])===87&&item.transform[5]>800);
      if(heading){
        const next=columns[0].find(item=>item.str===String(Number(heading.str)+1)&&Math.round(item.transform[4])>=86&&Math.round(item.transform[4])<=89);
        if(next){
          const boundary=next.transform[5];
          columns=[items.filter(item=>item.transform[5]>boundary+1),...columns.map(column=>column.filter(item=>item.transform[5]<=boundary+1))];
        }
      }
    }
    for (const column of columns) {
      for (const [i,item] of column.entries()) {
        const rest = column[i+1]?.str || "";
        const number = legacyUsp && [50,319].includes(Math.round(item.transform[4])) && Number(item.str)===markers.length+1 ? item.str :
          bank==="USP" && item.str==="{" ? rest :
          bank==="UNESP" && item.str==="QUESTÃO" ? column[i+2]?.str :
          bank==="UNESP" && item.str==="Q" &&
            column.slice(i,i+5).map(part=>part.str).join("").trim().toUpperCase()==="QUESTÃO" ? column[i+5]?.str :
          bank==="UNIFESP" ? item.str.match(/^QUESTÃO\s+(\d+)\./i)?.[1] : null;
        if (/^\d{1,3}$/.test(number||"")) {
          markers.push({number:Number(number),offset:length});
        }
        const fragment = item.str+(item.hasEOL?"\n":"");
        fragments.push(fragment);
        length+=fragment.length;
      }
      fragments.push("\n");
      length++;
    }
  }
  if (markers.length!==count || markers.some((marker,i)=>marker.number!==i+1)) {
    throw new Error("A numeração do caderno não corresponde à edição selecionada.");
  }

  const clean = text=>text.replace(/^UNIFESP[^\n]*Objetiva[^\n]*\n/gmi,"").trim();
  const whole = fragments.join("");
  const shared = new Map();
  const result = {};
  for (const [i,marker] of markers.entries()) {
    let block = whole.slice(marker.offset,markers[i+1]?.offset).replace(/^(?:\{\s*\d+\s*\}|QUESTÃO\s+\d+\.?)/i,"");
    if(legacyUsp)block=block.replace(/^\d{2,3}\s*/,"");
    {
      const common = block.match(/(?:TEXTO (?:PARA|COMUM)|LEIA O TEXTO A SEGUIR PARA RESPONDER [ÀA]S)[^\n]*QUEST[ÕO]ES\s+(?:DE\s+)?(\d+)\s+(?:E|A)\s+(\d+)[^\n]*\n([\s\S]*)$/i);
      if (common) {
        if (Number(common[1])===marker.number+1 && Number(common[2])-Number(common[1])<=4) {
          for (let n=Number(common[1]);n<=Number(common[2]);n++) shared.set(n,clean(common[3]));
        }
        block=block.slice(0,common.index);
      }
      if(bank==="USP") block=block.split(/#{3,}/)[0];
    }
    if (i===markers.length-1) block=block.split(/\n\s*(?:GABARITO|RASCUNHO|A1\s*$)/i)[0];
    if (bank==="UNIFESP" && i===markers.length-1) block=block.split(/\n\s*(?:1\.\s*A\s+B\s+C\s+D|RESPOSTAS|NOSSOS CURSOS)/i)[0];
    const options = [...block.matchAll(bank==="UNIFESP" ? /^\s*([A-D])\.\s*/gm : /^\s*\(([A-D])\)\s*/gm)];
    const complete = options.map(option=>option[1]).join("")==="ABCD";
    const statement = clean(block.slice(0,options[0]?.index));
    if (!statement) continue;
    const optionText = complete ? options.map((option,j)=>clean(block.slice(option.index+option[0].length,options[j+1]?.index))) : [];
    result[marker.number]={
      statement,
      context:shared.get(marker.number)||"",
      options:optionText,
    };
  }
  return result;
}

const downloadedTranscripts = new Map();

const transcriptCadernos = {
  "USP 2023": "8bc88f86023a14bfaf7705858478b5ff49b7222609cb78e3bc41ad79221adbac",
  "USP 2025": "673e6e52dfbaa184eae9e1b2016f1bc3ab95069f8f0cf491179656b33907a2df",
  "USP 2026": "f6200fdcb65fbf8fdc4e3676331cb709e12138e480083e4e2f1b96266cdc0127",
  "UNESP 2023": "7906fdec58096d20a4aba590fbf7ed23ae975b58996cf5e951fc2b7f51cb14c2",
  "UNESP 2024": "2b5c73c16821f555f189fa9bde3c7f28c8da510816048e529900a5591f5cf9b2",
  "UNIFESP 2023": "79d2fdff45564950ccbb9405e35a43d84059fd381c26228c9b397e5b1a82a7cf",
  "UNIFESP 2024": "cc4180ff6304ce21f350d1014cbed9f9fb64ce1688b75559a2e4252406a262d8",
  "UNESP 2025": "99958fda3c858d784a940107cd7cf048c233afe094dba53156fc6d15435b3fb4",
  "UNESP 2026": "5a5a3683344bea32faab402f8814b63b0137dd20c4d5e2869e89635bd79696b6",
  "UNIFESP 2025": "ecda9958497646ec25668013e939bf6f6e8991489bb68b31ffc9dfc22a6a7926",
  "UNIFESP 2026": "30b2bfa2e1b2e27b464e650c0f45a33fcf16a9891a90333e4797df75124b391a",
};


 // Earlier Medway cadernos use a single column and numbered headings.
 // Only the exact catalogued remote source is eligible. Local copies remain
 // PDF-only until a trusted SHA-256 is available.
const transcriptRemoteCadernos = {
  "UNIFESP 2021": {url:"https://storage.googleapis.com/imgs.medway.com.br/2020/12/5c08de9b-prova-residencia-medica-unifesp-com-gabarito-2021.pdf",pages:47,last:35,count:100},
  "UNIFESP 2022": {url:"https://site-medway.s3.sa-east-1.amazonaws.com/wp-content/uploads/sites/5/2026/06/09145959/UNIFESP-2022-r1.pdf",pages:40,last:38,count:100},
  "USP 2021": {url:"https://storage.googleapis.com/imgs.medway.com.br/2021/02/be9c10f8-prova-residencia-medica-gabarito-usp-sp-2021.pdf",pages:86,last:73,count:120},
};
function remoteTranscriptEdition(q) {
  const entry=transcriptRemoteCadernos[q.instituicao+" "+q.ano];
  return entry && q.pdf_url===entry.url ? entry : null;
}
function hasPdfTranscript(q) {
  return Boolean(transcriptCadernos[q.instituicao+" "+q.ano] || remoteTranscriptEdition(q));
}
function readMedwayArchiveText(pages,count) {
  const whole=pages.map(page=>page.items.filter(item=>typeof item.str==="string"&&item.transform[5]>30)
    .map(item=>item.str+(item.hasEOL?"\n":" ")).join("")
    .replace(/^[ \t]*(?:Medway\s*[-–].*|(?:UNIFESP|USP SP)\s+20\d{2}\s*[-–]\s*Objetiva[^\n]*|Páginas?\s+\d+\s*\/\s*\d+)[ \t]*$/gmi,"")).join("\n");
  const markers=[...whole.matchAll(/^[ \t]*QUESTÃO[ \t]+(\d{1,3})[ \t]*\.[ \t]*/gmi)];
  if(markers.length!==count || markers.some((m,i)=>Number(m[1])!==i+1)) throw new Error("Numeração divergente");
  const result={};
  for(const [i,m] of markers.entries()){
    const block=whole.slice(m.index+m[0].length,markers[i+1]?.index).trim();
    const options=[...block.matchAll(/^[ \t]*([A-D])\.[ \t]*/gm)];
    if(!options.length)continue;
    const statement=block.slice(0,options[0].index).trim();
    if(!statement)continue;
    const complete=options.map(o=>o[1]).join("")==="ABCD";
    const values=complete?options.map((o,j)=>block.slice(o.index+o[0].length,options[j+1]?.index).trim()):[];
    result[i+1]={statement,context:"",options:values.every(v=>v.length>0)?values:[]};
  }
  return result;
}

function pdfTranscriptFields(question) {
  const remote=remoteTranscriptEdition(question);
  if(remote) return ' data-transcript-bank="MEDWAY-ARCHIVE" data-transcript-count="'+remote.count+'" data-transcript-number="'+safe(question.numero)+'" data-transcript-remote-only="true" data-transcript-pages="'+remote.pages+'" data-transcript-last="'+remote.last+'"';
  const hash=transcriptCadernos[question.instituicao+" "+question.ano];
  if(!hash) return "";
  const count=question.instituicao==="USP"?120:100;
  const bank=question.ano===2023&&["USP","UNESP"].includes(question.instituicao)?question.instituicao+"-2023":question.instituicao;
  return ' data-transcript-bank="'+safe(bank)+'" data-transcript-count="'+count+
    '" data-transcript-number="'+safe(question.numero)+'" data-transcript-hash="'+hash+'"';
}

const pdfTranscriptBox = '<section class="pdf-transcript" hidden>'+
  '<h3>Enunciado do caderno</h3><div class="transcribed-context"></div>'+
  '<p class="transcribed-statement"></p>'+
  '<p class="muted">Texto extraído automaticamente. Consulte o PDF para figuras, tabelas e a formatação original.</p>'+
  '<ol type="A" hidden><li></li><li></li><li></li><li></li></ol></section>';

async function pdfMatchesCaderno(reader, bytes) {
  if(reader.dataset.transcriptRemoteOnly) return false;
  if(!reader.dataset.transcriptHash) return true;
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("")===reader.dataset.transcriptHash;
}

async function preparePdfTranscript(reader, doc, matchesCaderno) {
  const bank=reader.dataset.transcriptBank;
  if(!bank) return;
  const status=reader.querySelector(".pdf-transcript-status");
  status.textContent="Lendo enunciado e alternativas…";
  try {
    if(!matchesCaderno) {
      status.textContent=reader.dataset.transcriptRemoteOnly?"Nesta edição, a leitura em texto exige o PDF do link cadastrado. O arquivo local continua disponível para visualização.":"Para transcrever, selecione o PDF exato do link do caderno desta prova.";
      return;
    }
    const remote=bank==="MEDWAY-ARCHIVE";
    if(remote && (doc.numPages!==Number(reader.dataset.transcriptPages) || !Object.values(transcriptRemoteCadernos).some(entry=>entry.url===reader.dataset.pdfUrl && entry.pages===doc.numPages && entry.last===Number(reader.dataset.transcriptLast) && entry.count===Number(reader.dataset.transcriptCount)))) throw new Error("Caderno divergente");
    const pages=[];
    const last=remote?Number(reader.dataset.transcriptLast):doc.numPages;
    for(let number=1;number<=last;number++){
      if(!reader.isConnected) return;
      const page=await doc.getPage(number);
      pages.push(await page.getTextContent());
      page.cleanup();
    }
    const entries=remote?readMedwayArchiveText(pages,Number(reader.dataset.transcriptCount)):readQuestionText(pages,bank,Number(reader.dataset.transcriptCount));
    downloadedTranscripts.set(reader.dataset.pdfUrl,entries);
    if(reader.isConnected) showPdfTranscript(reader);
  } catch {
    status.textContent="A transcrição deste caderno não pôde ser conferida. Consulte a página do PDF.";
  }
}

function showPdfTranscript(reader) {
  const layout=reader.closest(".reader-layout");
  const box=layout?.querySelector(".pdf-transcript");
  const transcript=downloadedTranscripts.get(reader.dataset.pdfUrl)?.[reader.dataset.transcriptNumber];
  if(!box||!transcript) return;
  box.hidden=false;
  box.querySelector(".transcribed-context").textContent=transcript.context;
  box.querySelector(".transcribed-statement").textContent=transcript.statement;
  const buttons=layout.querySelectorAll("[data-pdf-choice]");
  if(transcript.options.length){
    buttons[0]?.parentElement.classList.replace("answer-grid","answer-list");
    transcript.options.forEach((option,index)=>{
      const target=buttons[index]?.querySelector(".transcribed-option")||box.querySelectorAll("li")[index];
      if(target) target.textContent=option||"Veja a imagem da alternativa no PDF.";
    });
    box.querySelector("ol").hidden=buttons.length>0;
  }
  const status=reader.querySelector(".pdf-transcript-status");
  status.textContent=transcript.options.length ? "Enunciado exibido na questão." : "As alternativas desta questão devem ser consultadas no PDF.";
}
