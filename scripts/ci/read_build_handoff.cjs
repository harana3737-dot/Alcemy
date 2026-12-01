// Чистый парсер лога CI. Не выполняет Git-операций; перед записью проверить HEAD и SHA blob.
function parseBuildHandoff(log, expectedSha) {
  const prefix='ALCEMY_BUILD_HANDOFF_V1 ';
  const records=log.split(/\r?\n/).flatMap(line=>{
    const offset=line.indexOf(prefix);
    if(offset<0)return [];
    return [JSON.parse(line.slice(offset+prefix.length))];
  });
  const fail=()=>{throw Error('Неполный или недопустимый пакет производных')};
  if(records.length<2)fail();
  const [manifest,...tail]=records,end=tail.pop();
  const sha=/^[0-9a-f]{40}$/;
  if(manifest.type!=='manifest'||!sha.test(expectedSha)||manifest.sha!==expectedSha||
    end.type!=='end'||end.sha!==expectedSha||!Array.isArray(manifest.files)||
    !manifest.files.length||end.count!==manifest.files.length)fail();
  const paths=new Set();
  let cursor=0,total=0;
  const files=manifest.files.map((meta,index)=>{
    const {path,before,after,bytes,chunks}=meta;
    if(typeof path!=='string'||path.startsWith('/')||path.includes('\\')||
      path.split('/').some(x=>!x||x==='..'||x==='.')||!/\.(html|md|json|csv)$/.test(path)||
      paths.has(path)||!sha.test(before)||!sha.test(after)||before===after||
      !Number.isSafeInteger(bytes)||bytes<0||!Number.isSafeInteger(chunks)||
      chunks!==Math.ceil(Math.ceil(bytes/3)*4/3000))fail();
    paths.add(path);total+=bytes;
    if(total>2000000)fail();
    let base64='';
    for(let part=0;part<chunks;part++){
      const row=tail[cursor++];
      if(!row||row.type!=='chunk'||row.file!==index||row.part!==part||
        typeof row.data!=='string'||!row.data.length||row.data.length>3000||
        (part<chunks-1&&row.data.length!==3000)||!/^[A-Za-z0-9+/]+={0,2}$/.test(row.data))fail();
      base64+=row.data;
    }
    if(base64.length!==Math.ceil(bytes/3)*4||
      (base64&&base64.length/4*3-(base64.endsWith('==')?2:base64.endsWith('=')?1:0)!==bytes))fail();
    return {path,before,after,bytes,base64};
  });
  if(cursor!==tail.length)fail();
  return {sha:manifest.sha,scope:manifest.scope,files};
}
if(typeof module!=='undefined')module.exports={parseBuildHandoff};
