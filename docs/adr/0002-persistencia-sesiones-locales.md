# ADR 0002 · Proyectos privados y sesiones locales

Estado: aceptado para el incremento 2.

Se usa PostgreSQL 17 con SQLAlchemy 2, Psycopg 3 y migraciones Alembic. La aplicación conserva el monolito modular y el motor independiente de infraestructura. La instancia de base de datos de Compose usa un volumen local y no publica puertos. El arranque espera a que termine la migración antes de servir tráfico. El script de desarrollo genera una credencial local de base de datos la primera vez y deja intactas las configuraciones posteriores.

Se elige una sesión opaca, revocable y con expiración. El navegador recibe la sesión en una cookie HttpOnly y SameSite Strict. La base de datos guarda su resumen. Las contraseñas se verifican con Argon2id. En HTTPS se configura la cookie Secure y un origen canónico. La interfaz y la API comparten origen, y las escrituras autenticadas verifican su origen. Este entorno se limita a desarrollo local.

El acceso a proyectos se resuelve con el usuario autenticado. Las consultas a escenarios y ejecuciones incluyen su proyecto y propietario, incluso si se conoce el identificador de otro usuario. Se indexan las claves foráneas de los recorridos usuales y se limita la lista de historial. Una versión de configuración es una instantánea JSONB validada por el contrato v1. Cada corrida guarda su versión, semilla, versión de motor y resultados para reconstruirla con precisión. Una edición posterior no altera su evidencia.

Los escenarios permanecen dentro de un proyecto y pueden guardarse sin simular. Se mantiene una operación independiente para ejecutar un borrador anónimo, de modo que el editor científico siga accesible sin cuenta mientras el proyecto aún se desarrolla.
