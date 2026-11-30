# MiCasa: prototipo web

MiCasa es un prototipo académico para registrar consumos manuales de agua y electricidad. Incluye calculadora eléctrica aproximada, acceso mediante Supabase Auth e historial con comparación de los dos últimos períodos registrados por servicio.

## Estado

El proyecto está preparado para conectar Supabase y desplegarse como un único servicio Node.js. La conexión real con Supabase y Render aún debe configurarse y probarse. La calculadora no guarda dispositivos individualmente. No hay restablecimiento de contraseña implementado en la interfaz ni prueba de seguridad externa. Usa datos ficticios en esta etapa.

## Requisitos

- Node.js 22 o superior.
- Un proyecto Supabase y un repositorio Git conectado a Render.
- Para confirmación de cuentas de usuarios externos, un proveedor SMTP configurado en Supabase.

## Configurar Supabase

1. Crear un proyecto y copiar su URL y clave publicable desde su panel. La clave publicable puede identificarse como publishable o anon. No usar ni publicar la clave secreta o service_role.
2. En el SQL Editor, ejecutar el archivo schema.sql. Habilita Row Level Security y políticas para limitar los registros al propietario autenticado.
3. Revisar la configuración de confirmación de correo y Site URL en Authentication. Al desplegar, agregar el dominio de la aplicación en la configuración de URLs de autenticación y configurar un servicio SMTP para usuarios externos. El correo predeterminado tiene restricciones y es solo para pruebas.
4. Probar que dos usuarios distintos no puedan acceder a registros ajenos; revisar las políticas y permisos en el proyecto real antes de una marcha blanca con personas.

## Ejecutar localmente

En una terminal abierta en esta carpeta, definir las variables SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY en el entorno. Consultar .env.example para conocer los nombres; el servidor no carga archivos .env automáticamente. Luego ejecutar `npm start` y abrir http://localhost:3000. Ejecutar `npm test` para las pruebas sin conexión.

## Publicar en Render

Subir todo el contenido de esta carpeta a un repositorio Git propio y conectar dicho repositorio con Render. Crear un Web Service Node con:
- Build command: `npm install`
- Start command: `npm start`
- Environment: `NODE_ENV=production`, `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`.

Render proporciona PORT automáticamente. Agregar la URL final a la configuración de autenticación de Supabase. Luego ejecutar una prueba de registro, confirmación, inicio de sesión y aislamiento de datos entre dos usuarios. Nunca guardar claves secretas en el repositorio.

## Datos y limitaciones

La tabla consumos almacena período, servicio, cantidad y monto. Un registro del mismo usuario, servicio y mes actualiza el anterior. El historial muestra los 100 registros más recientes. La seguridad de aislamiento depende de las políticas RLS de schema.sql y debe verificarse en el proyecto Supabase real. El control de intentos es básico y en memoria: no es adecuado para un entorno de alta escala. El despliegue gratuito de Render entra en reposo, y la base de Supabase Free puede pausarse por inactividad. Para producción real hacen falta configuración de correo, política de privacidad, recuperación de contraseña, respaldos, monitoreo y revisión de seguridad.
