"""Подтверждённые постоянные параметры группы. Остатки находятся в снимках."""
import json
from pathlib import Path

PROFILE = Path('scripts/cards/party_profile.json')
ROOT = Path(__file__).resolve().parents[2]


def load_profile(root=ROOT):
    return json.loads((root / PROFILE).read_text(encoding='utf-8'))


def inscription_values(profile):
    values = profile['lael']['inscription']
    arcana = values['intelligence'] + values['proficiency']
    return {**values, 'arcana': arcana, 'unadorned_arcana': arcana - values['diadem_bonus'],
            'total': arcana + values['home'] + values['spellbook'] + values['calligrapher']}
