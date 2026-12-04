# Seguridad

El puerto de Compose se limita a loopback. PostgreSQL y FastAPI viven detrás del proxy. El script de desarrollo genera la credencial local de base de datos y la conserva fuera de Git en un archivo con permiso de lectura exclusivo. La configuración de GitHub Actions usa una base desechable y permisos de lectura del repositorio.

Para el asistente, FastAPI verifica sesión, origen y propiedad antes de llamar al proveedor. Libera la conexión a PostgreSQL durante la espera. El servidor MCP usa stdio privado y carece de acceso directo a la base, credenciales de usuario o herramientas de ejecución. El modelo recibe únicamente la descripción o un catálogo de valores e identificadores, con nombres de estaciones reservados en FastAPI para construir el informe.

El adaptador limita el proveedor a una dirección local elegida por el operador y al modelo `qwen3:4b-instruct`. Se probó con Ollama iniciado con `OLLAMA_NO_CLOUD=1`. El proceso rechaza redirecciones, restringe los tiempos y el tamaño de respuesta, y admite una inferencia simultánea. Se valida cada propuesta contra el contrato de SimPy. El texto de una descripción no modifica el prompt de sistema ni los permisos. Si una respuesta incumple el esquema o refiere un dato inexistente, el asistente devuelve un error recuperable. Los valores del motor se construyen en código a partir de ejecuciones guardadas.

Las contraseñas de usuarios se procesan con Argon2id. La aplicación usa una sesión opaca con cookie HttpOnly, SameSite Strict, expiración y revocación al salir. El servidor conserva el resumen del token. Cada escritura privada verifica el origen, y las consultas limitan el acceso a proyectos, escenarios y ejecuciones por propietario y ruta. En HTTPS se configura Secure y el origen canónico. Para hospedar la aplicación para terceros también se requieren cuotas, límites externos y una política de operación para cuentas.

El motor acepta configuraciones versionadas con distribuciones conocidas y cadena acotada. La API rechaza valores no finitos, IDs repetidos, formas inválidas y cargas demasiado grandes. No ejecuta código suministrado por usuarios. La simulación manual funciona con la base de datos desactivada.

La futura IA del producto tendrá salida estructurada, prompts separados, límites de entrada, timeouts, errores públicos controlados y confirmación explícita del modelo. Resultados y nombres entrarán como datos. La salida del LLM no se interpreta como código ni instrucciones de infraestructura.

Los secretos, contraseñas y sesiones no se incluyen en capturas ni en el registro académico.
