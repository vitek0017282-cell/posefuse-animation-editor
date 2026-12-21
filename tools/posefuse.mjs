import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StdioClientTransport} from "@modelcontextprotocol/sdk/client/stdio.js";
import {readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";

const client=new Client({name:"PoseFuse CLI",version:"1.0"});
const [method="get_scene",source="{}"]=process.argv.slice(2);
try{
  const args=JSON.parse(source.startsWith("@")?(await readFile(source.slice(1),"utf8")).replace(/^\uFEFF/,""):source);
  await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL("../mcp.mjs",import.meta.url))]}));
  if(method==="list")console.log((await client.listTools()).tools.map(t=>t.name).join("\n"));
  else{
    const reply=await client.callTool({name:method,arguments:args},undefined,{timeout:150000});
    if(reply.isError)throw Error(reply.content[0].text);
    for(const part of reply.content){
      if(part.type==="text")console.log(part.text);
      if(part.type==="image"){
        const file=join(tmpdir(),"PoseFuse-"+randomUUID()+".jpg");
        await writeFile(file,Buffer.from(part.data,"base64"),{flag:"wx"});console.log(file);
      }
    }
  }
}catch(e){console.error(e.message);process.exitCode=1}
finally{await client.close()}
