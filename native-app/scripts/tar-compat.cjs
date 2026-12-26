// L'outil Expo 54 appelle `tar` 7, dont toutes les versions ont des alertes hautes non corrigées. Le verrou impose
// donc `tar` 8, sûr mais avec une autre interface : ce préchargement traduit l'unique appel d'Expo (décompresser
// son modèle de projet). À retirer quand Expo utilisera `tar` 8.
const Module = require('node:module');
const { Writable } = require('node:stream');

const load = Module._load;
let adapted;
Module._load = function (request, parent, isMain) {
  const real = load.call(this, request, parent, isMain);
  if (request !== 'tar' || typeof real?.extract !== 'function') return real;
  return (adapted ??= {
    ...real,
    extract(options) {
      const chunks = [];
      return new Writable({
        write(chunk, _encoding, done) {
          chunks.push(chunk);
          done();
        },
        final(done) {
          real.extract({ ...options, input: Buffer.concat(chunks) }).then(() => done(), done);
        },
      });
    },
  });
};
