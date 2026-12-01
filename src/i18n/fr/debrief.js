/*
  Constats et recommandations du débriefing.

  Chaque entrée est une phrase entière et autonome : le moteur d'analyse
  (src/utils/analysis.js) ne produit que { key, values, context }, jamais du
  texte. La phrase peut donc être restructurée librement.

  Les variantes `_gap` sont retenues lorsque l'allure citée est ajustée à la
  pente. En français le qualificatif est placé après l'allure, comme il se doit.
*/
export default {
  pacing: {
    negative: {
      title: "Un split négatif : plus rapide en seconde moitié",
      body: "Votre seconde moitié a tourné à {{lastPace}} contre {{firstPace}} sur la première — {{faster, number}} % plus rapide. Finir plus fort qu'au départ montre que l'effort initial était bien dans vos moyens.",
      body_gap: "Votre seconde moitié a tourné à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — {{faster, number}} % plus rapide. Finir plus fort qu'au départ montre que l'effort initial était bien dans vos moyens.",
    },
    even: {
      title: "Allure tenue jusqu'à l'arrivée",
      body: "Votre seconde moitié a tourné à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart — avec une variation d'un intervalle à l'autre de {{cv, number(maximumFractionDigits: 1)}} %. Moins de 2 % d'une moitié à l'autre, c'est ce que les analystes appellent une course régulière.",
      body_gap: "Votre seconde moitié a tourné à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart — avec une variation d'un intervalle à l'autre de {{cv, number(maximumFractionDigits: 1)}} %. Moins de 2 % d'une moitié à l'autre, c'est ce que les analystes appellent une course régulière.",
    },
    steady: {
      title: "Allure raisonnablement régulière",
      body: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, variation {{cv, number(maximumFractionDigits: 1)}} %. Les marathoniens les plus rapides restent sous 5 % d'une moitié à l'autre, et vous aussi.",
      body_gap: "Seconde moitié à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, variation {{cv, number(maximumFractionDigits: 1)}} %. Les marathoniens les plus rapides restent sous 5 % d'une moitié à l'autre, et vous aussi.",
    },
    controlled: {
      title: "Un ralentissement maîtrisé en seconde moitié",
      body: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — {{fade, number}} % plus lente. La plupart des coureurs ralentissent un peu en seconde moitié, et un écart sous {{drift, number}} % est typique d'une course bien menée sur cette distance.",
      body_gap: "Seconde moitié à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — {{fade, number}} % plus lente. La plupart des coureurs ralentissent un peu en seconde moitié, et un écart sous {{drift, number}} % est typique d'une course bien menée sur cette distance.",
    },
    drift: {
      title: "Un ralentissement plus marqué que la normale",
      body: "Votre seconde moitié a tourné à {{lastPace}} contre {{firstPace}} sur la première — {{fade, number}} % plus lente, au-delà des {{drift, number}} % d'une course typique sur cette distance. Ce n'est pas le mur, mais un départ plus patient ou une nutrition plus régulière ferait gagner du temps.",
      body_gap: "Votre seconde moitié a tourné à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — {{fade, number}} % plus lente, au-delà des {{drift, number}} % d'une course typique sur cette distance. Ce n'est pas le mur, mais un départ plus patient ou une nutrition plus régulière ferait gagner du temps.",
    },
    faded: {
      title: "Le mur en seconde moitié",
      body: "Votre seconde moitié a tourné à {{lastPace}} contre {{firstPace}} sur la première — {{fade, number}} % plus lente. Ralentir de {{wall, number}} % ou plus, c'est heurter le mur sur cette distance, ce qui oriente vers un départ trop rapide, la nutrition ou la chaleur plutôt que vers une portion isolée.",
      body_gap: "Votre seconde moitié a tourné à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — {{fade, number}} % plus lente. Ralentir de {{wall, number}} % ou plus, c'est heurter le mur sur cette distance, ce qui oriente vers un départ trop rapide, la nutrition ou la chaleur plutôt que vers une portion isolée.",
    },
    ultraNoBaseline: {
      title: "Aucun autre ultra pour comparer cette allure",
      body: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart. Un ultra ralentit davantage qu'une course plus courte et aucune étude ne fixe de norme : RaceIQ compare donc un ultra à vos autres ultras. Ajoutez-en un autre pour obtenir un verdict.",
      body_gap: "Seconde moitié à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart. Un ultra ralentit davantage qu'une course plus courte et aucune étude ne fixe de norme : RaceIQ compare donc un ultra à vos autres ultras. Ajoutez-en un autre pour obtenir un verdict.",
    },
    ultraBetter: {
      title: "Mieux géré que vos autres ultras",
      body_one: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, contre {{best, number}} % sur votre autre ultra. Ralentir est normal sur cette distance ; ralentir nettement moins que d'habitude est un vrai progrès.",
      body_other: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, contre {{best, number}} % sur le mieux géré de vos {{count}} autres ultras. Ralentir est normal sur cette distance ; ralentir nettement moins que d'habitude est un vrai progrès.",
      body_gap_one: "Seconde moitié à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, contre {{best, number}} % sur votre autre ultra. Ralentir est normal sur cette distance ; ralentir nettement moins que d'habitude est un vrai progrès.",
      body_gap_other: "Seconde moitié à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, contre {{best, number}} % sur le mieux géré de vos {{count}} autres ultras. Ralentir est normal sur cette distance ; ralentir nettement moins que d'habitude est un vrai progrès.",
    },
    ultraTypical: {
      title: "Une allure habituelle pour vos ultras",
      body_one: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, comparable aux {{worst, number}} % de votre autre ultra. Ralentir est normal sur cette distance : c'est une journée ordinaire pour vous.",
      body_other: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, comparable à vos {{count}} autres ultras (de {{best, number}} % à {{worst, number}} %). Ralentir est normal sur cette distance : c'est une journée ordinaire pour vous.",
      body_gap_one: "Seconde moitié à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, comparable aux {{worst, number}} % de votre autre ultra. Ralentir est normal sur cette distance : c'est une journée ordinaire pour vous.",
      body_gap_other: "Seconde moitié à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, comparable à vos {{count}} autres ultras (de {{best, number}} % à {{worst, number}} %). Ralentir est normal sur cette distance : c'est une journée ordinaire pour vous.",
    },
    ultraWorse: {
      title: "Un ralentissement plus fort que sur vos autres ultras",
      body_one: "Votre seconde moitié a tourné à {{lastPace}} contre {{firstPace}} sur la première — {{fade, number}} % plus lente, contre {{worst, number}} % sur votre autre ultra. Ralentir est normal sur cette distance, mais nettement plus que d'habitude : regardez l'allure de départ, la nutrition et la chaleur.",
      body_other: "Votre seconde moitié a tourné à {{lastPace}} contre {{firstPace}} sur la première — {{fade, number}} % plus lente, contre {{worst, number}} % au plus sur vos {{count}} autres ultras. Ralentir est normal sur cette distance, mais nettement plus que d'habitude : regardez l'allure de départ, la nutrition et la chaleur.",
      body_gap_one: "Votre seconde moitié a tourné à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — {{fade, number}} % plus lente, contre {{worst, number}} % sur votre autre ultra. Ralentir est normal sur cette distance, mais nettement plus que d'habitude : regardez l'allure de départ, la nutrition et la chaleur.",
      body_gap_other: "Votre seconde moitié a tourné à {{lastPace}} en allure ajustée à la pente contre {{firstPace}} sur la première — {{fade, number}} % plus lente, contre {{worst, number}} % au plus sur vos {{count}} autres ultras. Ralentir est normal sur cette distance, mais nettement plus que d'habitude : regardez l'allure de départ, la nutrition et la chaleur.",
    },
    rideNoBaseline: {
      title: "Aucune autre course à vélo pour comparer cette allure",
      body: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart. Les études d'allure portent sur des coureurs : RaceIQ compare donc une course à vélo à vos autres courses de la même discipline. Ajoutez-en une autre pour obtenir un verdict.",
    },
    rideBetter: {
      title: "Mieux géré que vos autres courses à vélo",
      body_one: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, contre {{best, number}} % sur votre autre course à vélo. Tenir la vitesse nettement mieux que d'habitude est un vrai progrès.",
      body_other: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, contre {{best, number}} % sur la mieux gérée de vos {{count}} autres courses à vélo. Tenir la vitesse nettement mieux que d'habitude est un vrai progrès.",
    },
    rideTypical: {
      title: "Une allure habituelle pour vos courses à vélo",
      body_one: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, comparable aux {{worst, number}} % de votre autre course à vélo. C'est une journée ordinaire pour vous.",
      body_other: "Seconde moitié à {{lastPace}} contre {{firstPace}} sur la première — soit {{fade, number(signDisplay: exceptZero)}} % d'écart, comparable à vos {{count}} autres courses à vélo (de {{best, number}} % à {{worst, number}} %). C'est une journée ordinaire pour vous.",
    },
    rideWorse: {
      title: "Un ralentissement plus fort que sur vos autres courses à vélo",
      body_one: "Votre seconde moitié a tourné à {{lastPace}} contre {{firstPace}} sur la première — {{fade, number}} % plus lente, contre {{worst, number}} % sur votre autre course à vélo. C'est nettement plus que d'habitude : regardez l'effort de départ, la nutrition et la chaleur.",
      body_other: "Votre seconde moitié a tourné à {{lastPace}} contre {{firstPace}} sur la première — {{fade, number}} % plus lente, contre {{worst, number}} % au plus sur vos {{count}} autres courses à vélo. C'est nettement plus que d'habitude : regardez l'effort de départ, la nutrition et la chaleur.",
    },
  },

  heat: {
    tracked: {
      title: "Votre ralentissement a suivi la montée du thermomètre",
      body: "La température sur le parcours est passée de {{tmin, number}} °C à {{tmax, number}} °C, et votre allure a cédé au même rythme. Une hausse de {{rose, number}} °C jusqu'au milieu des vingtaines suffit à provoquer une dérive cardiovasculaire, indépendamment de la forme.",
    },
    cool: {
      title: "La fraîcheur a servi votre gestion d'allure",
      body: "Les températures sont restées entre {{tmin, number}} °C et {{tmax, number}} °C — sous le seuil où la chaleur devient un facteur limitant — et la régularité de vos intervalles le reflète.",
    },
  },

  fuel: {
    light: {
      title: "Apport en glucides trop léger pour la durée",
      body: "Vous avez pris {{taken, number}} g/h ; la fourchette validée par la recherche pour un effort de {{durationMin, number}} minutes est de {{carbsLow, number}}–{{carbsHigh, number}} g/h. Ce déficit de {{gap, number}} g/h se paie le plus souvent tard, quand le glycogène s'épuise.",
    },
    matched: {
      title: "La nutrition était à la hauteur de la distance",
      body: "{{taken, number}} g/h se situe dans la fourchette de {{carbsLow, number}}–{{carbsHigh, number}} g/h pour cette durée, et vous avez tenu l'allure jusqu'au bout — reconduisez ce débit sur votre prochain effort de longueur comparable.",
    },
  },

  section: {
    fuelDropped: {
      title: "La nutrition a chuté là où votre allure a cédé",
      body: "Entre le km {{fromKm, number(maximumFractionDigits: 1)}} et le km {{toKm, number(maximumFractionDigits: 1)}}, votre apport en glucides était de {{carbRate, number}} g/h — soit {{gap, number}} g/h sous la fourchette de {{carbsLow, number}}–{{carbsHigh, number}} g/h pour un effort de {{durationMin, number}} minutes — et c'est exactement là que votre allure est passée de {{firstPace}} à {{lastPace}}. La dérive suit la nutrition, pas seulement la distance.",
    },
    fuelledClose: {
      title: "Vous avez alimenté la fin de course, et ça a tenu",
      body: "Sur la section finale, du km {{fromKm, number(maximumFractionDigits: 1)}} au km {{toKm, number(maximumFractionDigits: 1)}}, vous avez pris {{carbRate, number}} g/h — dans la fourchette de {{carbsLow, number}}–{{carbsHigh, number}} g/h — et l'allure s'est maintenue à {{lastPace}}. C'est précisément en fin de course que s'alimenter paie.",
    },
    fluidFell: {
      title: "L'hydratation a baissé quand la chaleur montait",
      body: "Entre le km {{fromKm, number(maximumFractionDigits: 1)}} et le km {{toKm, number(maximumFractionDigits: 1)}}, le parcours affichait {{curTemp, number}} °C en moyenne — contre {{prevTemp, number}} °C auparavant — et pourtant votre apport en liquides est tombé à {{curFluid, number}} ml/h contre {{prevFluid, number}} ml/h. L'hydratation doit augmenter avec la température, pas diminuer.",
    },
  },

  climb: {
    matched: {
      title: "Votre effort en montée valait votre allure sur le plat",
      body: "Sur des portions à {{grade, number(minimumFractionDigits: 1; maximumFractionDigits: 1)}} % de pente en moyenne, votre allure ajustée à la pente est restée à {{deltaPct, number(maximumFractionDigits: 0)}} % de votre effort sur le plat — une belle économie en montée sur ce parcours.",
    },
    costly: {
      title: "Les montées ont coûté plus que la pente ne l'explique",
      body: "Sur des portions à {{grade, number(minimumFractionDigits: 1; maximumFractionDigits: 1)}} % de pente en moyenne, votre effort ajusté à la pente a été {{deltaPct, number(maximumFractionDigits: 0)}} % plus lent que sur le plat — davantage que la seule pente ne l'explique, ce qui traduit généralement une perte de puissance ou de technique propre aux montées.",
    },
  },

  descent: {
    efficient: {
      title: "Les descentes ont récupéré du temps efficacement",
      body: "Sur des pentes à {{grade, number(minimumFractionDigits: 1; maximumFractionDigits: 1)}} % en moyenne, l'allure brute a été environ {{recovered, number(maximumFractionDigits: 0)}} % plus rapide que l'allure ajustée à l'effort — la gravité a fait son travail, sans signe de freinage excessif.",
    },
  },

  stops: {
    long: {
      title: "Le temps aux ravitaillements s'est accumulé",
      body: "Vous êtes resté à l'arrêt {{stopped}} au total sur {{count, number}} arrêts, soit {{pct, number}} % de votre temps final. Les allures par intervalle excluent ce temps : il n'est pas compté comme un ralentissement. C'est du temps à regagner sans courir plus vite.",
    },
  },

  rec: {
    heatPlan: {
      action: "Bâtir un plan d'allure spécifique chaleur au-delà de 24 °C",
      why: "Votre dérive sur cette course a coïncidé avec un pic à {{tmax, number}} °C. Partir 4 à 6 % plus lentement jusqu'à mi-parcours préserve plus de temps que cela n'en coûte dès qu'il fait chaud.",
    },
    raiseCarbs: {
      action: "Monter l'apport en glucides vers {{carbsLow, number}}–{{carbsHigh, number}} g/h",
      why: "À {{taken, number}} g/h, vous étiez {{gap, number}} g/h sous le bas de la fourchette de {{carbsLow, number}}–{{carbsHigh, number}} g/h pour des efforts de {{durationMin, number}} minutes. {{rationale}}",
    },
    holdCarbs: {
      action: "Tenir {{carbsLow, number}}–{{carbsHigh, number}} g/h du km {{fromKm, number(maximumFractionDigits: 1)}} au km {{toKm, number(maximumFractionDigits: 1)}}",
      why: "Vous avez sous-alimenté cette section de {{gap, number}} g/h, et c'est là que tout a lâché. Y tenir le débit cible est le changement le plus rentable sur ce parcours. {{rationale}}",
    },
    climbIntervals: {
      action: "Travailler des intervalles en côte à la pente de course",
      why: "Votre allure ajustée à la pente dans les montées de ce parcours est le signal le plus clair sur quoi travailler — des répétitions de côte autour de {{grade, number(maximumFractionDigits: 0)}} % de pente transféreront plus directement qu'un tempo sur le plat.",
    },
    aidStations: {
      action: "Préparez chaque ravitaillement avant d'y arriver",
      why: "{{stopped}} à l'arrêt, aucune forme physique ne les rattrape. Savoir ce que vous allez prendre, avoir les flasques ouvertes et les déchets prêts raccourcit chaque arrêt.",
    },
    openEasier: {
      action: "Tenir le premier tiers 3 à 5 s/km sous l'allure cible",
      why: "Votre écart positif de {{fade, number}} % sur cette course est la signature classique d'un départ trop rapide. Mettre quelques secondes de côté au départ est le temps le moins cher que vous trouverez.",
    },
  },

  headline: {
    strengthCool: "Une allure régulière par temps frais a produit un solide résultat.",
    strengthWarm: "L'allure est restée stable jusqu'à l'arrivée — une course bien exécutée.",
    limiterHot: "La chaleur a provoqué un ralentissement marqué dans les derniers kilomètres.",
    limiterCool: "L'allure s'est nettement délitée dans les derniers kilomètres.",
    mixed: "Un résultat mitigé — certains intervalles ont tenu, d'autres ont lâché.",
  },

  seed: {
    r1: "La chaleur et une première moitié trop rapide vous ont coûté la fin de course.",
    r2: "Un effort régulier dans les montées a livré votre meilleur ultra à ce jour.",
    r3: "De bonnes jambes, mais les secteurs face au vent ont coûté plus de temps que la nutrition.",
    r4: "Négative split par temps frais — votre forme est en avance sur votre calendrier de courses.",
  },

  /*
    Ce ne sont pas des constats mais des indications de couverture des données.
    Voir le commentaire de la version anglaise et toThreeFindings() dans
    src/utils/analysis.js.
  */
  context: {
    noSplits: {
      title: "Aucun temps intermédiaire pour cette course",
      body: "L'analyse de l'allure, de la baisse de régime et de la chaleur repose sur la série des intermédiaires. Ajoutez-les et le débriefing pourra expliquer comment l'effort a été réparti.",
    },
    noElevation: {
      title: "Aucune donnée de dénivelé",
      body: "Sans altitude par intermédiaire, il n'y a pas d'allure ajustée à la pente : impossible de distinguer les montées et les descentes des sections plates.",
    },
    noFueling: {
      title: "Aucune nutrition enregistrée",
      body: "Les glucides, les liquides et le sodium sont l'explication la plus fréquente d'une baisse de régime tardive. Enregistrez vos apports pour les comparer à la cible correspondant à cette durée.",
    },
    thinData: {
      title: "Peu d'éléments pour l'instant",
      body: "Les données de cette course ne permettent pas d'aller au-delà des constats ci-dessus. Plus de détails ici, ou plus de courses à comparer, transforment un résultat isolé en tendance.",
    },
  },

};
