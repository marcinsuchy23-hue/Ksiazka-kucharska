const FONT = 'NotoSans';
const FONTS = [
  {file:'NotoSans-Regular.ttf',kind:'normal'},
  {file:'NotoSans-Bold.ttf',kind:'bold'}
];
const PAGE_MARGIN = 39;
let resources;

async function fontData(file) {
  const response = await fetch(new URL(`./vendor/${file}`,import.meta.url));
  if (!response.ok) throw new Error('Nie udało się wczytać czcionki PDF.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  let data = '';
  for (let offset=0;offset<bytes.length;offset+=8192) {
    data += String.fromCharCode(...bytes.subarray(offset,offset+8192));
  }
  return btoa(data);
}

function loadResources() {
  if (!resources) {
    resources = Promise.all([
      import('./vendor/jspdf.umd.min.js?v=4.2.1'),
      ...FONTS.map(({file})=>fontData(file))
    ]).then(([, ...fonts])=>{
      const Pdf = globalThis.jspdf?.jsPDF;
      if (!Pdf) throw new Error('Nie udało się uruchomić zapisu PDF.');
      return {Pdf,fonts};
    }).catch(error=>{
      resources = undefined;
      throw error;
    });
  }
  return resources;
}

function recipeBlocks(recipe) {
  const blocks = [];
  function add(value,{size=10.5,kind='normal',gap=0,accent=false}={}) {
    const text = String(value??'').trim();
    if (text) blocks.push({text,size,kind,gap,accent});
  }
  const heading = {size:13,kind:'bold',gap:10,accent:true};
  const label = {size:10.5,kind:'bold',gap:4};
  add(recipe.name,{size:21,kind:'bold',accent:true});
  add([recipe.book,recipe.category,recipe.servings ? `Porcje: ${recipe.servings}` : ''].filter(Boolean).join(' · '),
    {size:9,gap:3});
  add(recipe.description,{gap:7});
  for (const [index, section] of (recipe.sections||[]).entries()) {
    add(section.name||`Etap ${index+1}`,heading);
    add(section.continuation,{size:9});
    add(section.description,{gap:3});
    if (section.ingredients?.length) {
      add('Składniki',label);
      for (const {amount,name} of section.ingredients) {
        const ingredient = [amount,name].filter(Boolean).join(' ');
        if (ingredient) add(`• ${ingredient}`);
      }
    }
    if (section.instructions) {
      add('Przygotowanie',label);
      add(section.instructions);
    }
  }
  if (recipe.remarks) {
    add('Uwagi',heading);
    add(recipe.remarks);
  }
  if (recipe.sourceUrl) add(`Źródło: ${recipe.sourceUrl}`,{size:9,gap:8});
  return blocks;
}

function pageLayout(doc,blocks,width,scale) {
  let height = 0;
  const lines = [];
  for (const {text,size,kind,gap,accent} of blocks) {
    const fontSize = size*scale;
    doc.setFont(FONT,kind);
    doc.setFontSize(fontSize);
    height += gap*scale;
    for (const paragraph of text.split(/\r\n?|\n/u)) {
      for (const line of paragraph ? doc.splitTextToSize(paragraph,width) : ['']) {
        if (line) lines.push({line,kind,accent,fontSize,y:height+fontSize});
        height += fontSize*1.35;
      }
    }
  }
  return {lines,height};
}

function fitLayout(doc,blocks,width,height) {
  const full = pageLayout(doc,blocks,width,1);
  if (full.height<=height) return full;
  // Shrinking reduces both font height and the number of wrapped lines.
  let low = height/full.height;
  let high = 1;
  let fitted = pageLayout(doc,blocks,width,low);
  for (let pass=0;pass<6;pass++) {
    const scale = (low+high)/2;
    const candidate = pageLayout(doc,blocks,width,scale);
    if (candidate.height<=height) {
      low = scale;
      fitted = candidate;
    } else {
      high = scale;
    }
  }
  return fitted;
}

export async function createCookbookPdf(recipes) {
  if (!recipes.length) throw new Error('Nie ma przepisów do zapisania w PDF.');
  const {Pdf,fonts} = await loadResources();
  const doc = new Pdf({orientation:'portrait',unit:'pt',format:'a4',compress:true,putOnlyUsedFonts:true,precision:4});
  for (const [index,{file,kind}] of FONTS.entries()) {
    doc.addFileToVFS(file,fonts[index]);
    doc.addFont(file,FONT,kind);
  }
  doc.setProperties({title:'Moja kuchnia — przepisy',creator:'Moja kuchnia'});
  const width = doc.internal.pageSize.getWidth()-2*PAGE_MARGIN;
  const height = doc.internal.pageSize.getHeight()-2*PAGE_MARGIN;
  for (const [index,recipe] of recipes.entries()) {
    if (index>0) doc.addPage();
    const layout = fitLayout(doc,recipeBlocks(recipe),width,height);
    for (const {line,y,fontSize,kind,accent} of layout.lines) {
      doc.setFont(FONT,kind);
      doc.setFontSize(fontSize);
      doc.setTextColor(...(accent ? [43,82,61] : [30,33,30]));
      doc.text(line,PAGE_MARGIN,PAGE_MARGIN+y);
    }
  }
  return doc.output('blob');
}
