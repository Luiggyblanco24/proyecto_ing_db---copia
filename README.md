# SUTENS — Plataforma Web del Sindicato

Sistema de información web para el **Sindicato Unitario de Trabajadores de la Educación de
Norte de Santander (SUTENS)**. «Defensa de la Educación, Unidad de los Trabajadores».
Centraliza el padrón de afiliados, la estructura de subdirectivas, la gestión documental y
la comunicación oficial, con control de acceso basado en roles (RBAC).

La identidad visual usa verde institucional (`#1B7A38`), amarillo lápiz (`#F59E0B`),
fondo crema (`#F8F6F0`) y texto carbón (`#1E293B`). Los logos SVG están en `public/brand/`.

## Estructura del repositorio

```
proyecto_ing_db/
├── database/             # Esquema, semillas y migraciones PostgreSQL
├── public/               # Login, registro, dashboard y recursos del backend
├── src/                  # API REST Node.js (Express + pg)
└── landing_page/         # Landing pública Astro + Tailwind
```

## 1. Crear la base de datos en PostgreSQL

```bash
# Crear la base de datos
createdb sutens

# Aplicar el esquema
psql -d sutens -f database/schema.sql

# Cargar datos semilla
psql -d sutens -f database/seed.sql
```

La semilla instala catálogos y galería. Para crear el primer administrador, registra al titular en `/register.html`, verifica su identidad y el radicado por un canal institucional y ejecuta `psql -d sutens -f database/primer-administrador.sql`. El titular usa la contraseña personal que eligió. En instalaciones anteriores aplica `database/migrations/023_retirar_credencial_demo.sql` en una ventana de mantenimiento. Desactiva la cuenta de muestra si conserva el hash distribuido e invalida sus sesiones. Si era el único administrador activo, usa el procedimiento anterior con el radicado verificado de una cuenta pendiente.

Si la base ya existía antes de la gestión de subdirectivas, aplica la migración una sola vez:

```bash
psql -d sutens -f database/migrations/001_gestion_subdirectivas.sql
psql -d sutens -f database/migrations/002_roles_laborales_sede.sql
psql -d sutens -f database/migrations/003_activar_afiliados_asignados.sql
psql -d sutens -f database/migrations/004_perfil_usuario.sql
psql -d sutens -f database/migrations/005_directiva_principal.sql
psql -d sutens -f database/migrations/006_tipo_evento.sql
psql -d sutens -f database/migrations/007_asistencia_eventos.sql
psql -d sutens -f database/migrations/008_cancelar_eventos.sql
psql -d sutens -f database/migrations/009_instituciones_educativas.sql
psql -d sutens -f database/migrations/010_afiliaciones_locales_directiva.sql
psql -d sutens -f database/migrations/011_galeria_publica.sql
psql -d sutens -f database/migrations/012_resoluciones_publicas.sql
psql -d sutens -f database/migrations/013_biblioteca_educativa_secretarios.sql
psql -d sutens -f database/migrations/014_administradores_sin_cargo_sindical.sql
psql -d sutens -f database/migrations/015_catalogos_roles_administrables.sql
psql -d sutens -f database/migrations/016_contrasena_temporal.sql
psql -d sutens -f database/migrations/017_radicados_sesiones_y_auditoria.sql
psql -d sutens -f database/migrations/018_autorizacion_datos_personales.sql
psql -d sutens -f database/migrations/019_origen_autorizacion_datos.sql
psql -d sutens -f database/migrations/020_indices_busqueda_afiliados.sql
psql -d sutens -f database/migrations/021_notificaciones_eventos.sql
psql -d sutens -f database/migrations/022_imagenes_portada.sql
```

> La migración 009 ya fue aplicada en la base existente. Aplica las migraciones posteriores que aún estén pendientes, en orden; no ejecutes otra vez una migración que ya terminó correctamente. La 011 crea la galería pública y carga de forma idempotente sus seis imágenes iniciales. La 012 agrega la opción de publicación pública de documentos sindicales. La 013 habilita la biblioteca educativa y permite varios Secretarios Generales. La 014 quita las asignaciones sindicales y laborales a quienes tengan el rol de acceso Administrador SUTENS, sin quitarles ese rol administrativo. La 015 permite clasificar nuevos cargos sindicales para la Directiva Departamental. La 016 habilita el restablecimiento temporal de contraseña e invalida sesiones anteriores.

La migración 017 agrega un radicado único a cada afiliado, sesiones revocables con expiración por inactividad (30 minutos por defecto; configurable con `JWT_IDLE_TIMEOUT_MINUTES`) y auditoría de aprobación/rechazo. Después de aplicarla, los JWT emitidos antes de la migración deberán renovarse iniciando sesión. `JWT_EXPIRES_IN` admite una duración en segundos o con sufijo `s`, `m`, `h` o `d`.

La migración 018 registra la versión y el texto aceptado del aviso de tratamiento de datos durante la afiliación; el formulario público lo exige y el alta administrativa registra al responsable que confirma disponer del soporte de autorización del titular. La migración 019 añade el origen y responsable del registro administrativo. El texto y el aviso de privacidad deben ser revisados y aprobados por el responsable jurídico antes de producción. No se inventan consentimientos para afiliaciones históricas.

Las cargas de documentos tienen un máximo de 5 MB y las imágenes públicas un máximo de 4 MB; ejecuta de nuevo `database/supabase-storage.sql` en Supabase para sincronizar los límites de los buckets existentes.

La migración 020 instala índices trigram concurrentes para acelerar las búsquedas parciales de afiliados por nombre y cédula sin bloquear las escrituras normales durante la creación.

### Modelo de datos (resumen)

| Grupo | Tablas |
|-------|--------|
| Personas y afiliación | `persona`, `afiliado` (con `estado`: pendiente/aprobado/rechazado/retirado) |
| Usuarios y RBAC | `usuario`, `rol_sistema`, `usuario_rol` |
| Estructura organizacional | `subdirectiva`, `institucion`, `sede`, `cargo_sindical`, `rol_laboral`, `subdirectiva_afiliado`, `afiliado_sede` |
| Gestión documental | `tipo_documento`, `documento`, `documento_sindical`, `categoria`, `documento_educativo`, `materia` |
| Calendario | `evento` |

La migración 005 marca `Directiva Departamental` como Directiva Principal y crea los cargos Presidente General, Vicepresidente General, Secretario General, Fiscal General y Tesorero General. Sus titulares tienen acceso al padrón y gestión global de afiliados; la aprobación de solicitudes está autorizada para Administración SUTENS y los titulares activos de la Directiva Departamental, mientras que el rechazo se mantiene limitado a Administración y Secretaría General. La migración 009 agrega instituciones educativas debajo de cada subdirectiva y organiza las sedes existentes en una institución temporal llamada `Institución por clasificar`, que puedes renombrar después. La migración 010 permite conservar el cargo departamental junto con una afiliación en otra subdirectiva; esa afiliación puede no tener cargo sindical y puede quedar sin sede ni rol laboral.

Aplica también `database/migrations/022_imagenes_portada.sql` en las bases existentes. Esta migración amplía `galeria_sutens` para guardar las ubicaciones de portada en la misma tabla. En el panel, Administradores SUTENS y miembros activos de la Directiva Departamental pueden abrir **Gestión → Imágenes de la portada** para editar el carrusel y las fotos de Quiénes somos, Beneficios y Actividades. Pueden reutilizar fotos de Comunicaciones, cargar JPG, PNG o WebP de hasta 4 MB y restaurar cada imagen original. Cada cambio se refleja al volver a cargar la portada.

## 2. Instalar y compilar la landing pública

```bash
cd landing_page
npm install
npm run build
```

El build estático queda en `landing_page/dist`; Express lo sirve como portada.

## 3. Levantar el backend (Node.js)

Desde la raíz del repositorio:

```bash
npm install
# Copia .env.example a .env y configura DATABASE_URL, JWT_SECRET y las variables de Supabase
npm run dev
```

El servidor queda en `http://localhost:3000`. En producción, compila primero la landing y luego inicia Express con `npm start`.

En producción, configura `CORS_ORIGINS` como una lista separada por comas de los orígenes exactos autorizados para consumir la API (por ejemplo, el dominio de Vercel, sin rutas). No uses `*`. Mantén `DATABASE_URL` y `JWT_SECRET` como variables secretas del proveedor de despliegue; no subas `.env` ni archivos de configuración local al repositorio.

### Descargas con identidad SUTENS

Los informes del padrón incluyen el logo tanto en Excel como en PDF. Las descargas sindicales y educativas producen una copia PDF con una portada SUTENS y conservan sin cambios el archivo original almacenado. Los archivos PDF se incorporan detrás de la portada; los archivos DOC y DOCX se convierten primero a PDF.

Para habilitar la conversión de Word, instala LibreOffice en el equipo que ejecuta el backend y asegúrate de que `soffice` esté disponible en `PATH`. Si está instalado en otra ubicación, configura `LIBREOFFICE_PATH` con la ruta completa al ejecutable `soffice` (por ejemplo, `C:\Program Files\LibreOffice\program\soffice.exe` en Windows). Si falta LibreOffice, la descarga Word devuelve un error explícito y el original permanece intacto.

### Interfaz web (frontend)

Al abrir `http://localhost:3000` verás el sitio público de SUTENS:

- `/` → **Landing pública Astro**
- `/login.html` → **Iniciar sesión** (el panel requiere una sesión válida)
- `/register.html` → **Registro público de afiliación**
- `/dashboard.html` → **Panel**: requiere haber iniciado sesión; las solicitudes pendientes aparecen por defecto y se puede buscar por nombre o cédula y filtrar por subdirectiva.
- `/Nosotros/` → Directiva Departamental y galería pública; administración y miembros activos de la Directiva Departamental pueden gestionar las imágenes al iniciar sesión.
- `/Secretarias/` → Presidentes, vicepresidentes y cargos administrativos de las subdirectivas.
- `/Afiliate/` → Registro en línea y descarga del formulario PDF.
- En la vista **Biblioteca sindical** del panel se puede elegir qué documentos aparecen en el slider de `/Comunicaciones/`; solo Administración o la Directiva Departamental pueden cambiar su visibilidad pública.
- La **Biblioteca educativa** permite a todos los afiliados aprobados compartir guías organizadas por grado y materia, así como metodologías de apoyo docente sin grado ni materia. El autor o cualquier miembro activo de la Directiva Departamental puede eliminar cada recurso.

### Endpoints disponibles

| Método | Ruta | Acceso | Descripción |
|--------|------|--------|-------------|
| POST | `/api/auth/registrar` | Público | Crea afiliado y cuenta con estado pendiente de validación sindical |
| POST | `/api/auth/login` | Público | Inicio de sesión (devuelve JWT) |
| GET | `/api/auth/me` | Autenticado | Perfil del usuario actual |
| POST | `/api/auth/cambiar-contrasena-temporal` | Autenticado con cambio pendiente | Cambia la contraseña temporal; el resto de la API permanece bloqueada hasta completarlo |
| GET | `/api/public/directivas/departamental` | Público | Integrantes activos de la Directiva Departamental, con foto de perfil |
| GET | `/api/public/directivas/subdirectivas` | Público | Presidentes, vicepresidentes y cargos administrativos de las subdirectivas |
| GET | `/api/public/galeria` | Público | Lista imágenes y descripciones de la galería |
| POST/PATCH/DELETE | `/api/public/galeria` | Administrador o Directiva Departamental | Gestiona imágenes de la galería |
| GET | `/api/public/documentos` | Público | Lista documentos sindicales autorizados para publicación con descripción, tipo y fecha |
| GET | `/api/public/documentos/:id/descargar` | Público | Descarga una copia PDF con portada SUTENS de un documento sindical visible públicamente |
| PATCH | `/api/auth/me` | Autenticado | Actualiza datos propios, contraseña y foto de perfil (JPG/PNG/WebP, máximo 4 MB) |
| GET | `/api/biblioteca` | Afiliado aprobado | Lista documentos sindicales por fecha descendente |
| GET | `/api/biblioteca/categorias` | Afiliado aprobado | Lista categorías documentales |
| GET | `/api/biblioteca/:id/archivo` | Afiliado aprobado | Descarga una copia PDF con portada SUTENS del documento sindical |
| GET | `/api/biblioteca/educativa` | Afiliado aprobado | Lista guías por grado y materia y metodologías de apoyo docente |
| GET | `/api/biblioteca/educativa/materias` | Afiliado aprobado | Catálogo de materias para clasificar guías |
| GET | `/api/biblioteca/educativa/:id/archivo` | Afiliado aprobado | Descarga una copia PDF con portada SUTENS del material educativo |
| POST | `/api/biblioteca/educativa` | Afiliado aprobado | Comparte guía por grado y materia o metodología general de apoyo docente |
| DELETE | `/api/biblioteca/educativa/:id` | Autor o Directiva Departamental activa | Elimina material educativo |
| POST | `/api/biblioteca` | Admin o presidente, vicepresidente, secretario o fiscal activo | Sube un PDF, DOC o DOCX (máximo 5 MB) |
| PATCH | `/api/biblioteca/:id` | Autor, admin o Directiva Departamental | Edita título, categoría, descripción o reemplaza el archivo |
| PATCH | `/api/biblioteca/:id/publicacion` | Administrador o Directiva Departamental | Publica u oculta un documento sindical en Comunicaciones |
| DELETE | `/api/biblioteca/:id` | Autor, admin o Directiva Departamental | Elimina el registro y el archivo privado |
| GET | `/api/calendario/eventos` | Afiliado autenticado | Actividades departamentales y de su subdirectiva |
| POST | `/api/calendario/eventos` | Administrador o dirigente autorizado | Crear reunión, asamblea, capacitación u otra actividad |
| PATCH | `/api/calendario/eventos/:id/asistencia` | Afiliado con acceso al evento | Confirmar o cancelar asistencia |
| PATCH | `/api/calendario/eventos/:id/realizado` | Administrador o dirigente del evento | Marcar como realizada después de la hora de inicio |
| PATCH | `/api/calendario/eventos/:id/cancelar` | Administrador o dirigente del evento | Cancelar la actividad antes de su inicio |
| GET | `/api/calendario/eventos` | Autenticado | Próximas actividades de su subdirectiva y Directiva Departamental; esta última se muestra a todos |
| POST | `/api/calendario/eventos` | Administrador o dirigente | Crear actividad general o de subdirectiva, según alcance del cargo |
| GET | `/api/afiliados?q=texto&cargo=Presidente&rol=Rector&id_subdirectiva=1&estado=aprobado&estado_sindical=activo` | Administrador o Directiva Principal | Busca por nombre/cédula y filtra el padrón global |
| GET | `/api/afiliados/exportar?formato=excel` | Administrador o Directiva Principal | Descarga resultados filtrados como XLSX (`excel`) o PDF (`pdf`) |
| GET | `/api/afiliados/roles` | Administrador | Lista los roles disponibles |
| PATCH | `/api/afiliados/:id/asignacion` | Administrador o Directiva Principal | Actualizar afiliación local; sede y rol laboral son opcionales y se asignan juntos, al igual que el cargo local |
| PATCH | `/api/afiliados/:id/estado-sindical` | Administrador o Directiva Principal | Marcar afiliado como `activo` o `inactivo` |
| POST | `/api/afiliados` | Administrador | Registrar usuario (aprobado + rol) |
| DELETE | `/api/afiliados/:id` | Administrador | Elimina permanentemente afiliación y cuenta; protege la cuenta propia y al último administrador |
| POST | `/api/afiliados/:id/contrasena-temporal` | Administrador | Genera una contraseña temporal de un solo uso para el próximo ingreso |
| PATCH | `/api/afiliados/:id/estado` | Administrador o Secretario General | Aprobar/rechazar solicitud |
| PATCH | `/api/afiliados/:id/roles` | Administrador | Reemplazar roles de un usuario (`{"roles":["Afiliado"]}`) |
| GET | `/api/membresia/afiliados?q=texto&cargo=Vicepresidente&rol=Profesor&id_subdirectiva=1&limit=200&offset=0` | Administrador o dirigente aprobado | Admin/directiva principal consulta el padrón completo; dirigentes locales consultan su subdirectiva asignada. El límite máximo es 500 |
| GET | `/api/membresia/exportar?formato=pdf` | Administrador o dirigente aprobado | Descarga el padrón visible con los filtros activos; `formato=excel` genera XLSX |
| GET | `/api/subdirectivas` | Autenticado | Lista la jerarquía de subdirectivas, instituciones educativas y sedes |
| POST | `/api/subdirectivas/:id/instituciones` | Administrador o Directiva Principal | Crea una institución educativa dentro de una subdirectiva |
| PATCH | `/api/subdirectivas/:id` | Administrador o Directiva Principal | Cambia el nombre de una subdirectiva |
| PATCH | `/api/subdirectivas/instituciones/:id` | Administrador o Directiva Principal | Cambia el nombre de una institución educativa |
| POST | `/api/subdirectivas/instituciones/:id/sedes` | Administrador o Directiva Principal | Crea una sede dentro de una institución educativa |
| PATCH | `/api/subdirectivas/sedes/:id` | Administrador o Directiva Principal | Cambia el nombre de una sede |
| GET | `/api/subdirectivas/cargos` | Administrador o Directiva Principal | Lista cargos sindicales y si pueden repetirse |
| GET | `/api/subdirectivas/roles-laborales` | Administrador o Directiva Principal | Lista roles educativos disponibles para asignar en una sede |
| POST | `/api/subdirectivas/cargos` | Administrador | Agrega una opción de cargo sindical |
| POST | `/api/subdirectivas/roles-laborales` | Administrador | Agrega una opción de rol docente |
| POST | `/api/subdirectivas` | Administrador o Directiva Principal | Crear subdirectiva (`{"nombre":"..."}`) |
| POST | `/api/chatbot/visitante/conversar` | Público | Responde preguntas libres con la información de la landing y hasta seis mensajes de contexto |
| POST | `/api/chatbot/informes` | Administrador SUTENS o Directiva Departamental activa | Genera informes agregados predefinidos; no devuelve datos personales |
| POST | `/api/chatbot/informes/exportar` | Administrador SUTENS o Directiva Departamental activa | Descarga el resumen agregado en Excel y admite los formatos nominales autorizados |

Los informes del asistente solo aceptan códigos y filtros estructurados del catálogo. La
autorización se valida en el servidor; los resultados son de alcance global para Administración
y Directiva Departamental activa, suprimen grupos con menos de cinco afiliados y se ejecutan en una transacción
de solo lectura. `CHATBOT_ENABLED=false` por defecto oculta el widget y bloquea
`/api/chatbot/*` con 404; con `true` explícito se habilitan la ayuda y los informes autorizados.
La visibilidad se obtiene del perfil autenticado; una pestaña abierta debe recargarse tras
cambiar la bandera, pero el servidor actualizado sigue bloqueando las peticiones.
Los límites configurables son 30 solicitudes por usuario cada 60 segundos,
5 segundos de timeout y 200 filas máximas. Ajusta `CHATBOT_REPORT_RATE_LIMIT`,
`CHATBOT_REPORT_RATE_WINDOW_MS`, `CHATBOT_REPORT_TIMEOUT_MS`,
`CHATBOT_REPORT_MAX_ROWS` y `CHATBOT_REPORT_MIN_GROUP_SIZE` en el entorno del servidor.
Los límites de frecuencia de informes y descargas, sus contadores y las alertas de volumen
se mantienen en memoria por proceso y se reinician al reiniciarlo. Con varias instancias,
cada una mantiene su propia ventana: el mismo usuario puede acumular solicitudes en distintas
instancias y la alerta puede no detectar el volumen conjunto. Para aplicar límites y alertas
globales haría falta un almacenamiento compartido con operaciones atómicas y expiración de
ventanas, además de definir su disponibilidad y tratamiento de fallos; no está implementado.
El asistente resuelve la ayuda verificada en el panel. Biblioteca, perfil y calendario usan los datos disponibles para la cuenta. Los cambios de contraseña y foto se completan en Mi cuenta. Las aprobaciones y asignaciones se confirman en Administración.

La conversación libre usa Cloudflare Workers AI desde el backend. Para habilitarla configura
`CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN` como secretos, más `CLOUDFLARE_AI_MODEL` si
quieres elegir otro modelo. Usa la plantilla de token de Workers AI o concede Workers AI Read y Edit en la cuenta correspondiente; no lo incluyas
en el frontend ni en Git. El límite inicial es de 20 mensajes por usuario cada 60 segundos.
Antes de procesar datos personales con un proveedor externo, revisa la política institucional de
tratamiento de datos. El chatbot redacta correos, teléfonos y secuencias numéricas en el backend,
y no envía cédulas en el flujo de gestión de afiliados.
La exportación vuelve a consultar los datos en una transacción de lectura con una instantánea
consistente, por lo que puede diferir del informe mostrado si los datos cambiaron. El formato `resumen` que ofrece el chat incluye los grupos visibles, cantidades, filtros y avisos. Los formatos `pdf` y
`excel` de la API incluyen datos individuales con el formato del padrón; la alternativa de correos incluye
únicamente direcciones. Solo se incluyen personas de grupos visibles, nunca de grupos
suprimidos exclusivamente; una persona presente en varios grupos puede aparecer si al menos
uno de ellos es visible. Se incluye una fila por persona: para informes por estructura se
muestra una asignación que cumple los filtros y pertenece a un grupo visible; en informes por
estado o fecha se muestra una asignación disponible, si existe. Estas descargas requieren una
finalidad y autorización de tratamiento aprobadas por SUTENS y no preservan la privacidad de
los informes agregados frente a consultas repetidas o solapadas. El acceso es para Administrador
SUTENS y Directiva Departamental activa. Las descargas están apagadas por defecto: para habilitarlas se debe
establecer explícitamente `CHATBOT_DOWNLOADS_ENABLED=true`, previa revisión de seguridad y legal.
La respuesta del informe indica su disponibilidad y el servidor verifica la bandera en cada
descarga. Los eventos de descargas incluyen tipo de archivo, informe, nombres de filtros sin
valores y cantidad cuando esté disponible. Los eventos autenticados de informes, exportaciones
y rechazos de autorización incluyen una referencia seudónima HMAC derivada del ID autenticado
y `JWT_SECRET`, no el ID directo; rotar el secreto cambia la referencia. Los logs deben
mantenerse restringidos y tener retención definida; los metadatos pueden ser sensibles por
contexto.
Los PDF generados desde el chatbot incluyen la leyenda `Informe generado con chatbot SUTENS` en
el pie de la primera página. El panel también ofrece “Mis datos” para consultar únicamente los
campos básicos del perfil autenticado.
El límite independiente es de 5 intentos por usuario cada 10 minutos y 1.000 registros por
archivo. Se configuran con `CHATBOT_DOWNLOAD_RATE_LIMIT`, `CHATBOT_DOWNLOAD_RATE_WINDOW_MS`
y `CHATBOT_DOWNLOAD_MAX_RECORDS` (máximo 9.999); un exceso devuelve 422 sin truncar.
`CHATBOT_DOWNLOAD_ALERT_RECORDS` define el umbral de alerta de volumen acumulado (2.000 por
ventana). Los contadores y alertas son por proceso, se reinician y no bloquean la extracción
distribuida ni garantizan que no haya inferencias entre consultas. Véase
[descargas del chatbot](docs/chatbot-descargas.md).
Los informes pueden aplicar supresión complementaria cuando solo un grupo queda por debajo
del umbral para dificultar la inferencia por resta dentro de una respuesta. **La supresión por
consulta no garantiza anonimato frente a consultas solapadas**: por ejemplo, 40 personas en
total menos 39 activas revela una inactiva aunque el grupo de inactivas se haya suprimido.
El acceso autorizado de Directiva Departamental no vuelve anónimos estos informes; sus titulares
activos también pueden consultar datos personales mediante el padrón y las descargas autorizadas.
Afiliados y otros roles no reciben este acceso. La prueba de integración marcada
`LIMITACIÓN CONOCIDA` reproduce el caso con datos sintéticos; que pase confirma que el riesgo
existe, no que esté mitigado. La evaluación de consultas combinadas con otras estadísticas sigue
pendiente y forma parte de la revisión de operación descrita en
[descargas del chatbot](docs/chatbot-descargas.md).
El aviso de supresión solo aparece cuando se aplica.
Los conteos por subdirectiva pueden solaparse cuando una persona tiene más de una asignación;
la respuesta advierte cuando esto ocurre entre grupos visibles. El informe mensual
avisa si existen aprobaciones sin fecha, que no se cuentan.

Las pruebas unitarias se ejecutan con `node --test tests/chatbot-reports.test.js`. Para la
integración en Windows, ejecuta `.\tests\run-chatbot-reports-integration.ps1`; requiere
PostgreSQL instalado (por defecto busca `C:\Program Files\PostgreSQL\18\bin`). El script
inicia un clúster temporal local, crea una base desechable, carga `database/schema.sql` y
10.000 registros sintéticos, ejecuta las pruebas/mediciones y elimina la base y el clúster.
No se conecta a `DATABASE_URL`, a la base local habitual ni a producción.
La visibilidad del widget se comprueba con `node --test tests/chatbot-download-ui.test.js`;
usa Chromium de Playwright o el ejecutable indicado en `PLAYWRIGHT_CHROMIUM_EXECUTABLE` y simula las respuestas del servidor. El script de PostgreSQL también verifica las correcciones de la auditoría en una segunda base temporal.
Las pruebas de la bandera global se ejecutan con `node --test tests/chatbot-feature.test.js`.
El procedimiento de despliegue, monitoreo y rollback está en
[operación del chatbot](docs/chatbot-operacion.md).

### Ejemplo de uso

```bash
# 1. Solicitar el registro de un docente
curl -X POST http://localhost:3000/api/auth/registrar \
  -H "Content-Type: application/json" \
  -d '{"nombre1":"Juan","apellido1":"Rojas","cedula":"1090999999","correo":"juan@mail.com","usuario":"juan","password":"TU_CONTRASEÑA_PERSONAL","autorizo_tratamiento":true}'

# La solicitud queda pendiente de validación por la Directiva.

# 2. Iniciar sesión como administrador
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"usuario":"TU_USUARIO","password":"TU_CONTRASEÑA"}'

# 3. Listar afiliados pendientes (usa el token del paso 2)
curl http://localhost:3000/api/afiliados?estado=pendiente \
  -H "Authorization: Bearer <TOKEN>"
```

## Despliegue: Vercel + Render + Supabase

La landing y las páginas HTML se publican como sitio estático en Vercel; Render ejecuta
Express y Supabase proporciona PostgreSQL y almacenamiento duradero. El backend conserva la
autorización de documentos: el bucket privado no se consulta directamente desde el navegador.

### Preparar Supabase

1. Crea un proyecto Supabase y migra/importa el esquema y los datos PostgreSQL que vas a
   conservar. Revisa las migraciones ya aplicadas antes de ejecutar otras.
2. En SQL Editor ejecuta [`database/supabase-storage.sql`](database/supabase-storage.sql).
   Crea un bucket público para fotos de perfil y otro privado para documentos.
3. Obtén `SUPABASE_URL`, la clave **service_role** y una `DATABASE_URL` con TLS. Usa la
   conexión pooler recomendada por Supabase para servicios persistentes si la conexión directa
   no es compatible con tu red.
4. Antes de desplegar la API, copia esas variables en el `.env` local y migra los archivos
   locales presentes:

   ```bash
   npm run migrate:storage
   ```

   El script conserva los archivos originales locales, usa sus nombres actuales para mantener
   las referencias existentes en la base de datos y puede repetirse de forma segura.

### Desplegar la API en Render

Conecta el repositorio a Render y crea el servicio desde [`render.yaml`](render.yaml). El
[`Dockerfile`](Dockerfile) instala LibreOffice para conservar la descarga PDF con portada de
los documentos Word. Render solicita las variables marcadas como secretas; configura:

- `DATABASE_URL`: conexión TLS a PostgreSQL.
- `DATABASE_SSL_CA`: certificado raíz PEM descargado desde Database Settings → SSL Configuration en Supabase. Es necesario si el runtime no confía en la cadena del servidor; el backend conserva la verificación TLS.
- `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`: credenciales privadas del proyecto.
- `CORS_ORIGINS`: origen exacto del sitio Vercel, sin rutas ni barra final.
- `CHATBOT_ENABLED=true` y `CHATBOT_DOWNLOADS_ENABLED=true`: el blueprint habilita el widget,
  los informes autorizados y sus descargas en Render. Para staging, cambia ambas a `false` hasta
  completar la validación; al sincronizar cambios del blueprint, confirma los valores efectivos
  en el servicio y reinícialo/redespliega para cargarlos.
- `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN`: credenciales del proveedor IA, solo en el
  entorno del servidor. El Account ID no es secreto, pero también se configura fuera del código.
- `CLOUDFLARE_AI_MODEL`: modelo de Workers AI; la configuración inicial usa `@cf/google/gemma-4-26b-a4b-it`.
- `CHATBOT_CONVERSATION_RATE_LIMIT` y `CHATBOT_CONVERSATION_RATE_WINDOW_MS`: límite de conversación.
- `JWT_SECRET`: Render genera uno automáticamente desde el blueprint.

El plan de Render está en `free` para permitir iniciar sin comprometer un gasto. Los servicios
gratuitos pueden suspenderse por inactividad; para uso productivo continuo, elige un plan
siempre activo y valida los límites de memoria y tiempo de arranque de LibreOffice.

### Desplegar el sitio en Vercel

Importa el mismo repositorio en Vercel con la raíz del proyecto en `./`. [`vercel.json`](vercel.json)
instala y compila Astro, copia al resultado las páginas y recursos estáticos del backend (sin
copiar uploads locales) y reescribe `/api/*` hacia `https://sutens-api.onrender.com/api/*`.
Si Render asigna otra URL, actualiza ese destino y vuelve a desplegar. Usa Node.js 22.19 o
superior para compilar.

Actualiza `CORS_ORIGINS` en Render con el dominio Vercel real (y dominios personalizados si
corresponde). **No configures la clave `SUPABASE_SERVICE_ROLE_KEY` en Vercel** ni la incluyas
en el frontend; solo existe en el servidor Render. Revisa `/health`, inicio de sesión, subida y
descarga de documentos y carga de fotos tras el despliegue.

## Notas sobre el diseño

- **RBAC separado**: `rol_sistema` (Administrador SUTENS, Afiliado, Público) es distinto de
  `rol_laboral` (rector, coordinador, docente…). Esto corrige la mezcla del DER original.
- **Documentos**: se eliminó la tabla `biblioteca` (era circular). `documento` apunta directo
  a `tipo_documento`, y las subclases `documento_sindical` / `documento_educativo` heredan
  mediante `id_documento` (patrón superclase/subclase).
- **Cardinalidades**: `persona 1:1 afiliado` y `afiliado 1:1 usuario` (un docente = una cuenta).
- **Aprobación**: el `afiliado` nace en estado `pendiente`; el administrador lo aprueba/rechaza
  (panel de aprobación, HU-07).

## Próximos pasos sugeridos

1. Módulo de subdirectivas, instituciones educativas y sedes (CRUD).
2. Repositorio documental (subir/descargar archivos, actas y comunicados).
3. Calendario de eventos (tabla `evento` ya creada).
4. Dashboard de KPIs (reportes sobre afiliados y sedes).
