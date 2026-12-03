# Seguridad

El entorno de desarrollo y el puerto publicado por Compose se limitan a loopback. El backend vive en una red privada en Compose y el frontend usa rutas relativas. Para una publicación futura se requieren autenticación, cuotas por usuario, límites de concurrencia y tiempos de ejecución fuera del proceso web.

La API solo acepta configuraciones versionadas con distribuciones conocidas y una cadena de estaciones acotada. Debe rechazar valores no finitos, IDs repetidos, estructuras inesperadas y cargas que excedan sus límites. El servidor no ejecuta texto ingresado como código y no necesita acceder a servicios externos en el incremento inicial.

La IA del producto queda para un incremento con salida estructurada, separación de prompts y lógica, límites de longitud, timeout, filtrado de errores y confirmación explícita del modelo. Resultados, nombres y entradas se tratarán como datos. La salida del LLM nunca se interpretará como código o instrucciones de infraestructura.

La CI mantiene permisos de lectura del repositorio. Los secretos y credenciales locales no pertenecen a capturas ni al registro académico.
