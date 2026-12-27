import os from "node:os";
import {syncBuiltinESMExports} from "node:module";
os.networkInterfaces=()=>({lo:[{address:"127.0.0.1",family:"IPv4",internal:true}]});
syncBuiltinESMExports();
