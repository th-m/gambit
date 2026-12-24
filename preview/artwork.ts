import {createHash} from "node:crypto";
import {readFileSync, readdirSync} from "node:fs";
import {dirname, join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import type {Plugin} from "vite";

const root = fileURLToPath(new URL("./themes/", import.meta.url));
const inputs = ["court/art.ts","orbit/art.ts","bay/art.ts","extras.ts","scenes.ts"];
const digest = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
const webp = /"data:image\/webp;base64,([A-Za-z0-9+/=]+)"/g;

function inventory() {
  const result: Record<string,string> = {};
  const artwork = "spy/art";
  const vectors = readdirSync(join(root,artwork)).filter(name=>name.endsWith(".svg")).sort();
  if (vectors.length !== 11) throw Error("Expected all eleven agent portraits");
  for (const name of [...inputs,...vectors.map(file=>artwork+"/"+file),"scenery/wick.svg","scenery/mesa.svg"]) {
    const raw = readFileSync(join(root,name),"utf8");
    if (name.endsWith(".svg")) {
      if (/<script\b|<foreignObject\b|\son\w+\s*=|(?:xlink:)?href\s*=\s*["'](?!#|data:image\/png;base64,)/i.test(raw))
        throw Error("External or executable SVG content in "+name);
    } else {
      const images = Array.from(raw.matchAll(webp));
      if(images.length !== (name==="scenes.ts"?3:1)) throw Error("Unexpected illustration count in "+name);
      for(const [,encoded] of images) {
        const bytes=Buffer.from(encoded,"base64");
        if(bytes.toString("ascii",0,4)!=="RIFF" || bytes.toString("ascii",8,12)!=="WEBP")
          throw Error("Invalid WebP in "+name);
      }
    }
    result[name]=digest(raw);
  }
  for (const file of readdirSync(join(root,"table-art")).filter(name => name.endsWith(".webp"))) {
    const name = "table-art/" + file;
    const bytes = readFileSync(join(root,name));
    if (bytes.toString("ascii",0,4) !== "RIFF" || bytes.toString("ascii",8,12) !== "WEBP")
      throw Error("Invalid WebP in "+name);
    result[name] = digest(bytes);
  }
  return result;
}

// Local, PR and Amplify builds read identical, pinned web inputs without AWS credentials.
export function artwork(): Plugin {
  return {
    name:"gambit-artwork",
    enforce:"pre",
    apply:"build",
    buildStart() {
      const expected: Record<string,string> = JSON.parse(readFileSync(join(root,"checksums.json"), "utf8"));
      const actual = inventory();
      for(const name of new Set([...Object.keys(actual),...Object.keys(expected)]))
        if (actual[name]!==expected[name]) throw Error("Unverified artwork: "+name);
    },
    transform(source, id) {
      const path=relative(root,id);
      if (!inputs.includes(path)) return;
      let n=0;
      const code=source.replace(webp, (_,data:string)=>{
        const name=path==="scenes.ts" ? "picker-"+(++n) : path==="extras.ts" ? "ensemble" : dirname(path);
        const ref=this.emitFile({type:"asset",name:name+".webp",source:Buffer.from(data,"base64")});
        return "import.meta.ROLLUP_FILE_URL_"+ref;
      });
      return {code,map:null};
    },
  };
}
