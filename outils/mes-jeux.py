"""Crée src/mes-jeux.js : les jeux de NaikeR proposés d'office, avec leur icône réduite et leur affiche (src/affiches/<adresse>.webp, 1280 x 720, sans texte ni boutons). python outils/mes-jeux.py"""
import base64, io, json, pathlib
from PIL import Image
RACINE = pathlib.Path(__file__).resolve().parent.parent
PROJETS = next(p for p in RACINE.parents if (p / '.claude').is_dir())  # dossier de tous les projets
JEUX = [  # adresse, nom, icône dans les dossiers voisins, teinte de la lumière (OKLCH, 0 à 360)
    ('apes-strong-together', 'Apes Strong Together', 'apes-strong-together/appli/icones/icone.png', 138),
    ('bizim-bakkal-3d', 'Bizim Bakkal 3D', 'bizim-bakkal-3d/appli/icones/icone.png', 28),
    ('bizim-bakkal-2d', 'Bizim Bakkal 2D', 'bizim-bakkal/appli/play/icone-512.png', 262),
    ('dolmus-express', 'Dolmuş Express', 'trois-jeux/appli/icones/dolmus-express.png', 350),
    ('dernier-phare', 'Le Dernier Phare', 'trois-jeux/appli/icones/dernier-phare.png', 195),
    ('okey-dokey', 'Okey Dokey', 'trois-jeux/appli/icones/okey-dokey.png', 165),
]
liste = []
for adresse, nom, icone, teinte in JEUX:
    b = io.BytesIO()
    Image.open(PROJETS / icone).convert('RGBA').resize((96, 96), Image.LANCZOS).save(b, 'WEBP', quality=85)
    liste.append({'url': f'https://naiker03.github.io/{adresse}/', 'nom': nom, 'teinte': teinte, 'icone': 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()})
    print(adresse, len(liste[-1]['icone']))
(RACINE / 'src/mes-jeux.js').write_text('// Fichier créé par outils/mes-jeux.py : ne pas modifier à la main.\nmodule.exports = ' + json.dumps(liste, ensure_ascii=False, indent=1) + ';\n', encoding='utf8', newline='\n')
