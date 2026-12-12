# ADR 001 · Base de recuperación

[DECIDIDO] El checkpoint parte de `591946de4d85841c1cff92928a62fef45106eb3c`, preservado en GitHub. Su ancestro `6f1dd1e` tiene el mismo árbol que el main remoto `042a5c5`. Los dos commits de merge exclusivos de main aportan historia. Los cinco exclusivos de la base preservada recuperan la retirada del archivo de cookies, identidad y alcance, ventas, pruebas, gobierno y medios de marca.

[DESCARTADO] Una sustitución total por la alternativa IAM perdería la línea de trabajo de dashboard y ventas. Se conserva `686d97b` para contrastar contratos, limitación de intentos y pruebas en R1/R3. Cada incorporación requerirá análisis de compatibilidad.

[EN DISCUSIÓN] La integración del trabajo histórico en main requiere revisión de los cambios acumulados. El PR de checkpoint puede revisarse por commits y queda en borrador. Las referencias de archivo mantienen sus SHA.

[SUPUESTO] La disponibilidad de los documentos definitivos del fundador puede precisar el diseño posterior. R0 conserva los contratos en ejecución y registra las lagunas en el índice. Reabrir esta decisión si aparece una referencia posterior con trabajo exclusivo.
