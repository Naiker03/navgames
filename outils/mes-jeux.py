"""Crée src/mes-jeux.js : les jeux de NaikeR proposés d'office, avec leur icône réduite. python outils/mes-jeux.py"""
import base64, io, json, pathlib
from PIL import Image
RACINE = pathlib.Path(__file__).resolve().parent.parent
JEUX = [  # adresse, nom, icône dans les dossiers voisins
    ('apes-strong-together', 'Apes Strong Together', 'apes-strong-together/appli/icones/icone.png'),
    ('bizim-bakkal-3d', 'Bizim Bakkal 3D', 'bizim-bakkal-3d/appli/icones/icone.png'),
    ('bizim-bakkal-2d', 'Bizim Bakkal 2D', 'bizim-bakkal/appli/play/icone-512.png'),
    ('dolmus-express', 'Dolmuş Express', 'trois-jeux/appli/icones/dolmus-express.png'),
    ('dernier-phare', 'Le Dernier Phare', 'trois-jeux/appli/icones/dernier-phare.png'),
    ('okey-dokey', 'Okey Dokey', 'trois-jeux/appli/icones/okey-dokey.png'),
]
liste = []
for adresse, nom, icone in JEUX:
    b = io.BytesIO()
    Image.open(RACINE.parent / icone).convert('RGBA').resize((96, 96), Image.LANCZOS).save(b, 'WEBP', quality=85)
    liste.append({'url': f'https://naiker03.github.io/{adresse}/', 'nom': nom, 'icone': 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()})
    print(adresse, len(liste[-1]['icone']))
(RACINE / 'src/mes-jeux.js').write_text('// Fichier créé par outils/mes-jeux.py : ne pas modifier à la main.\nmodule.exports = ' + json.dumps(liste, ensure_ascii=False, indent=1) + ';\n', encoding='utf8', newline='\n')
