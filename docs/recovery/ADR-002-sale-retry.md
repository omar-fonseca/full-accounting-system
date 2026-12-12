# ADR 002 · Origen API e identidad de la operación de venta

[DECIDIDO] R0-SEC-02 usa VITE_API_URL_DEV en desarrollo, con localhost:5000 como valor local predeterminado. La compilación de producción usa VITE_API_URL_PROD y el cliente exige HTTPS. El cliente propaga el error de transporte y permite un reintento explícito. Las solicitudes con otro origen o una base diferente se rechazan antes de adjuntar credenciales.

[DECIDIDO] POST /sales requiere Idempotency-Key en formato UUID v4. El hook crea una clave para cada nueva operación y conserva una copia de su payload y estación al reintentar. Otro cliente HTTP debe hacer lo mismo. La autorización se evalúa en cada solicitud, incluso cuando la venta ya existe.

La identidad persistida utiliza SHA-256 sobre versión del contrato, organización, estación, usuario y clave. Los primeros 96 bits forman el ObjectId de la venta y aprovechan el índice único _id que MongoDB crea para toda colección. Se conserva el hash completo para detectar colisiones. El hash de la petición incluye los campos admitidos del ítem, pago y turno, casteados con los defaults de Mongoose. Excluye fecha, impuestos y totales calculados por el servidor.

[DECIDIDO] Una colisión de inserciones concurrentes recupera la venta ganadora solo dentro del ámbito autorizado. Un contenido diferente devuelve 409. El hash completo también debe coincidir. La creación y los metadatos de idempotencia se guardan en el mismo documento. La garantía utiliza el índice de _id y evita depender de la construcción de un índice secundario durante este incremento. Consultas existentes ordenan por soldAt. Los nuevos identificadores carecen de significado temporal.

Las ventas históricas conservan sus identificadores y pueden leerse sin metadatos nuevos. Los consumidores HTTP deben enviar la clave al crear. La firma interna sin clave sigue disponible para los llamadores anteriores y carece de garantía de reintento. La protección requiere conservar la venta y su identidad histórica. El reprovisionamiento de datos debe preservar esos campos.

[EN DISCUSIÓN] R4 trasladará esta restricción al contrato de PostgreSQL con un identificador de operación y alcance únicos. La cola durable de operaciones del cliente pertenece al diseño híbrido posterior. Actualmente la operación pendiente vive en el hook durante su montaje. Al recargar o iniciar una venta nueva se debe reconciliar el resultado incierto antes de registrar otra operación.
