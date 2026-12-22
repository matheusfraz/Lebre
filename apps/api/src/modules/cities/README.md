# modules/cities

The 5,571 cities of Brazil (5,570 municipalities and Brasília) (table `cities`, filled by the migration that created it: IBGE code as the id, name, state, center and a search key).

- `GET /cities?q=`: search as the user types, for the city a professional serves. Names that start with the text come first; a trailing state ("leopoldina mg") narrows to that state.
- A professional serves exactly one city (`professional_profiles.city_id`), any city in Brazil. Every address also points at its city (`addresses.city_id`), taken from the CEP: by the IBGE code ViaCEP returns, or by name and state. Search, open orders, suggestions and demand alerts match the two ids, so cities with the same name in different states never mix.
- `addressPoint`: an address keeps the point the phone found when it is near its city's center (`ADDRESS_POINT_MAX_KM`), and otherwise goes to the center.
