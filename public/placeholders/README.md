# Immagini placeholder per sport

L'app mostra qui l'immagine illustrativa di un luogo quando non ha ancora foto,
scelta in base allo **sport principale** del luogo.

Convenzione: un file PNG per sport, chiamato `<sport>.png`.

File attesi:

- `calisthenics.png`
- `gym.png`
- `running.png`
- `cycling.png`
- `swimming.png`
- `football.png`
- `basketball.png`
- `tennis.png`
- `climbing.png`
- `yoga.png`
- `hiking.png`
- `other.png`

Se un file manca, l'app ripiega automaticamente su un'immagine generica inclusa
nel bundle (`src/placeholders/outdoor.jpg`), senza mostrare immagini rotte.

Suggerimento: usa immagini con proporzioni ~16:9 (es. 640×360) per una resa
ottimale nella card sopra il pin e nella scheda di dettaglio.
