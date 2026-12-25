// Tests fonctionnels : la charge réelle du runner CI ne doit pas reporter les agents.
import os from "node:os";
os.loadavg=()=>[0,0,0];
