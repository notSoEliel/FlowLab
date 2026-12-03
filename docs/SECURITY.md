# Seguridad

El puerto de Compose se limita a loopback. PostgreSQL y FastAPI viven detrás del proxy. El script de desarrollo genera la credencial local de base de datos y la conserva fuera de Git en un archivo con permiso de lectura exclusivo. La configuración de GitHub Actions usa una base desechable y permisos de lectura del repositorio.

Las contraseñas de usuarios se procesan con Argon2id. La aplicación usa una sesión opaca con cookie HttpOnly, SameSite Strict, expiración y revocación al salir. El servidor conserva el resumen del token. Cada escritura privada verifica el origen, y las consultas limitan el acceso a proyectos, escenarios y ejecuciones por propietario y ruta. En HTTPS se configura Secure y el origen canónico. Para hospedar la aplicación para terceros también se requieren cuotas, límites externos y una política de operación para cuentas.

El motor acepta configuraciones versionadas con distribuciones conocidas y cadena acotada. La API rechaza valores no finitos, IDs repetidos, formas inválidas y cargas demasiado grandes. No ejecuta código suministrado por usuarios. La simulación manual funciona con la base de datos desactivada.

La futura IA del producto tendrá salida estructurada, prompts separados, límites de entrada, timeouts, errores públicos controlados y confirmación explícita del modelo. Resultados y nombres entrarán como datos. La salida del LLM no se interpreta como código ni instrucciones de infraestructura.

Los secretos, contraseñas y sesiones no se incluyen en capturas ni en el registro académico.
