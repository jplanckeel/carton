# Être trouvé par les moteurs et les assistants IA

Le référencement (SEO) et la présence dans les réponses des assistants (GEO) reposent sur la même base : des pages publiques claires, lisibles sans JavaScript, et tout le reste tenu à l'écart.

## Ce qui est en place

| Élément | Où |
| --- | --- |
| Nom du site, titres, descriptions, étapes et questions fréquentes | `api/src/site.ts` |
| Adresse publique, reprise dans toutes les balises | variable `BASE_URL` |
| `/robots.txt`, `/sitemap.xml`, `/llms.txt`, image d'aperçu, balises | `api/src/http/seo.ts` |
| Contenu des pages publiques, écrit à la compilation | `web/src/prerender.tsx` |

Pour ajouter une page publique : une entrée dans `PAGES`, un écran dans `web/src/prerender.tsx` et une route dans `web/src/router.tsx`. Le plan du site suit tout seul.

## Ce qui reste privé

Seules les pages de `PAGES` sont proposées aux moteurs. Les autres écrans, l'API, et tout ce qui commence par `/s/` ou `/g/` répondent avec l'en-tête `X-Robots-Tag: noindex`.

`robots.txt` n'interdit pas `/s/` et `/g/` aux moteurs classiques, et c'est voulu : un moteur qui ne peut pas ouvrir une page ne voit pas son `noindex` et peut afficher son adresse, et WhatsApp pourrait ne plus montrer l'aperçu. L'API reste ouverte aussi, car Google en a besoin pour afficher l'accueil. Les robots des IA, dont les éditeurs ne documentent pas `noindex`, ont en plus une interdiction sur ces liens.

Les robots d'entraînement (GPTBot, ClaudeBot, CCBot…) peuvent lire les pages publiques. Pour le refuser sans sortir des recherches, donne-leur un groupe à part avec `Disallow: /`, et laisse `OAI-SearchBot`, `Claude-SearchBot` et `PerplexityBot`.

## Ce que ça ne fait pas

- `llms.txt` est facultatif : [Google dit ne pas l'utiliser](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide). Il coûte peu et peut servir à d'autres outils.
- Aucune balise ne garantit d'être cité. Ce qui compte ensuite : du contenu original, et des sites de jeux qui parlent de l'app.

## Après la mise en ligne

- [ ] Vérifier que `BASE_URL` est l'adresse définitive : changer de domaine plus tard demande des redirections.
- [ ] Ouvrir `https://ton-domaine/robots.txt` et `/sitemap.xml`.
- [ ] Déclarer le domaine dans [Google Search Console](https://search.google.com/search-console), par un enregistrement DNS, puis y envoyer `sitemap.xml`.
- [ ] Faire pareil dans [Bing Webmaster Tools](https://www.bing.com/webmasters), qui peut importer le site depuis Search Console.
- [ ] Tester l'accueil avec l'inspection d'URL de Search Console et vérifier que le texte s'affiche.
- [ ] Un mois plus tard, regarder les recherches qui amènent du monde, et écrire la page suivante d'après elles.
