-- ============================================================
-- 1. MODIFICACIÓN DE LA ESTRUCTURA DE LAS TABLAS
-- ============================================================

-- ALTER TABLE permite modificar la estructura de una tabla
-- que ya existe en la base de datos.
--
-- ADD COLUMN agrega una nueva columna.
-- IF NOT EXISTS evita intentar crearla nuevamente si ya existe.
--
-- avatar_url almacena la dirección de la fotografía de perfil
-- de cada usuario.

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- Se agrega image_url a la tabla reglamento para almacenar
-- la dirección de las imágenes asociadas a las reglas viales.
--
-- El tipo TEXT permite guardar direcciones URL de longitud variable.

ALTER TABLE public.reglamento
ADD COLUMN IF NOT EXISTS image_url TEXT;


-- ============================================================
-- 2. ASIGNACIÓN DE PERMISOS A LOS USUARIOS
-- ============================================================

-- GRANT concede permisos sobre las tablas.
-- SELECT permite consultar registros.
-- INSERT permite agregar registros.
-- UPDATE permite modificar registros.
-- DELETE permite eliminar registros.
--
-- authenticated representa el rol de los usuarios que iniciaron
-- sesión en Supabase.

GRANT SELECT, UPDATE ON public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.reglamento TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.conductores TO authenticated;

GRANT SELECT, INSERT
ON public.evaluaciones TO authenticated;

GRANT SELECT, INSERT
ON public.respuestas_evaluacion TO authenticated;

-- USAGE permite utilizar las secuencias.
-- SELECT permite consultar sus valores.
-- Las secuencias se utilizan, por ejemplo, para generar
-- identificadores numéricos automáticamente.

GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA public TO authenticated;


-- ============================================================
-- 3. FUNCIONES PARA IDENTIFICAR LOS ROLES
-- ============================================================

-- CREATE OR REPLACE FUNCTION crea una función o sustituye
-- su definición si ya existe.
--
-- RETURNS BOOLEAN indica que devuelve un valor verdadero
-- o falso.
--
-- LANGUAGE SQL especifica que su contenido está escrito en SQL.
-- STABLE indica que el resultado se considera estable durante
-- una misma consulta.
-- SECURITY DEFINER hace que se ejecute con los privilegios
-- de quien definió la función.
-- SET search_path establece el esquema que utilizará.

CREATE OR REPLACE FUNCTION public.es_administrador()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    -- EXISTS comprueba si existe al menos un registro
    -- que cumpla las condiciones indicadas.
    --
    -- auth.uid() obtiene el identificador del usuario
    -- que tiene iniciada la sesión.
    --
    -- La función devuelve TRUE si su perfil tiene el rol
    -- Administrador y FALSE en caso contrario.

    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
        AND rol = 'Administrador'
    );
$$;


-- Esta función obtiene el rol almacenado en el perfil
-- del usuario que inició sesión.
--
-- RETURNS TEXT indica que devuelve una cadena de texto.
-- Se utiliza para consultar el rol actual de la cuenta.

CREATE OR REPLACE FUNCTION public.rol_actual()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT rol
    FROM public.profiles
    WHERE id = auth.uid();
$$;


-- REVOKE ALL retira los permisos anteriores sobre las funciones
-- al rol PUBLIC, que representa los permisos generales.
--
-- GRANT EXECUTE concede permiso para ejecutar las funciones
-- únicamente a los usuarios autenticados.

REVOKE ALL ON FUNCTION public.es_administrador() FROM public;
REVOKE ALL ON FUNCTION public.rol_actual() FROM public;

GRANT EXECUTE ON FUNCTION public.es_administrador() TO authenticated;
GRANT EXECUTE ON FUNCTION public.rol_actual() TO authenticated;


-- ============================================================
-- 4. ACTIVACIÓN DE SEGURIDAD POR FILAS (RLS)
-- ============================================================

-- ALTER TABLE modifica la configuración de cada tabla.
--
-- ENABLE ROW LEVEL SECURITY activa RLS (Row Level Security).
-- Este mecanismo permite establecer políticas que determinan
-- qué registros puede consultar o modificar cada usuario.

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reglamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conductores ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 5. POLÍTICAS DE SEGURIDAD PARA LOS PERFILES
-- ============================================================

-- DROP POLICY IF EXISTS elimina una política anterior
-- solamente si existe.
--
-- Esto permite volver a definirla sin generar un error
-- por tener una política con el mismo nombre.

DROP POLICY IF EXISTS "Perfil propio o administrador"
ON public.profiles;

-- CREATE POLICY establece una nueva regla de acceso.
-- FOR SELECT indica que controla las consultas.
-- TO authenticated limita su aplicación a usuarios autenticados.
-- USING establece la condición que debe cumplirse para consultar.
--
-- La condición permite consultar el perfil propio o cualquier
-- perfil cuando quien consulta es administrador.

CREATE POLICY "Perfil propio o administrador"
ON public.profiles
FOR SELECT
TO authenticated
USING (
    id = auth.uid()
    OR public.es_administrador()
);


-- Se elimina la política anterior antes de crear la nueva.

DROP POLICY IF EXISTS "Actualizar perfil propio sin cambiar rol"
ON public.profiles;

-- FOR UPDATE establece las condiciones para modificar registros.
-- USING comprueba que el registro que se quiere modificar
-- pertenezca al usuario que inició sesión.
--
-- WITH CHECK comprueba que, después de la modificación,
-- el registro siga perteneciendo al usuario y conserve
-- el mismo rol que tenía antes.
--
-- Esto evita que un usuario cambie su propio rol mediante
-- una actualización normal de su perfil.

CREATE POLICY "Actualizar perfil propio sin cambiar rol"
ON public.profiles
FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (
    id = auth.uid()
    AND rol = public.rol_actual()
);


-- ============================================================
-- 6. POLÍTICAS DE SEGURIDAD PARA EL REGLAMENTO
-- ============================================================

-- Se elimina la política anterior de consulta si existe.

DROP POLICY IF EXISTS "Reglamento visible para usuarios autenticados"
ON public.reglamento;

-- Esta política permite que cualquier usuario autenticado
-- consulte los registros del reglamento.
--
-- USING (true) significa que no se agrega una restricción
-- adicional por registro para esta operación.

CREATE POLICY "Reglamento visible para usuarios autenticados"
ON public.reglamento
FOR SELECT
TO authenticated
USING (true);


-- Se elimina la política anterior de administración si existe.

DROP POLICY IF EXISTS "Administrador administra reglas"
ON public.reglamento;

-- FOR ALL aplica la política a todas las operaciones:
-- SELECT, INSERT, UPDATE y DELETE.
--
-- USING comprueba si el usuario puede operar sobre el registro.
-- WITH CHECK valida que el registro cumpla la condición
-- después de una inserción o modificación.
--
-- En este caso, ambas condiciones requieren que el usuario
-- tenga permisos de administrador.

CREATE POLICY "Administrador administra reglas"
ON public.reglamento
FOR ALL
TO authenticated
USING (public.es_administrador())
WITH CHECK (public.es_administrador());


-- ============================================================
-- 7. POLÍTICAS DE SEGURIDAD PARA LOS CONDUCTORES
-- ============================================================

-- Se elimina la política administrativa anterior si existe.

DROP POLICY IF EXISTS "Administrador administra conductores"
ON public.conductores;

-- Permite a los administradores consultar, insertar,
-- modificar y eliminar registros de conductores.

CREATE POLICY "Administrador administra conductores"
ON public.conductores
FOR ALL
TO authenticated
USING (public.es_administrador())
WITH CHECK (public.es_administrador());


-- Se elimina la política anterior de consulta individual.

DROP POLICY IF EXISTS "Conductor consulta sus registros"
ON public.conductores;

-- Permite que cada conductor consulte únicamente los registros
-- cuyo perfil_id coincide con el identificador de su sesión.
--
-- Esto evita que un conductor consulte los registros
-- pertenecientes a otras cuentas.

CREATE POLICY "Conductor consulta sus registros"
ON public.conductores
FOR SELECT
TO authenticated
USING (perfil_id = auth.uid());


-- ============================================================
-- 8. CONFIGURACIÓN DEL ALMACENAMIENTO DE AVATARES
-- ============================================================

-- INSERT INTO agrega un bucket al sistema de almacenamiento
-- de Supabase.
--
-- Un bucket funciona como un contenedor donde se guardan archivos.
-- En este caso se utiliza para almacenar fotografías de perfil.
--
-- public = true permite que las imágenes sean accesibles
-- mediante sus direcciones públicas.

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id)
DO UPDATE SET public = true;


-- Se elimina la política anterior de lectura de avatares.

DROP POLICY IF EXISTS "Avatar público visible"
ON storage.objects;

-- Permite consultar públicamente los archivos almacenados
-- en el bucket avatars.

CREATE POLICY "Avatar público visible"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'avatars');


-- Se elimina la política anterior de carga de fotografías.

DROP POLICY IF EXISTS "Usuario sube su avatar"
ON storage.objects;

-- Permite que un usuario autenticado cargue su fotografía.
--
-- storage.foldername(name) obtiene las carpetas de la ruta
-- del archivo.
--
-- [1] selecciona la primera carpeta.
-- auth.uid()::text convierte el identificador del usuario
-- en texto para compararlo con el nombre de esa carpeta.
--
-- Así, cada usuario puede guardar archivos dentro de su
-- propia carpeta.

CREATE POLICY "Usuario sube su avatar"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
);


-- Se elimina la política anterior de actualización.

DROP POLICY IF EXISTS "Usuario actualiza su avatar"
ON storage.objects;

-- Permite actualizar archivos del bucket avatars únicamente
-- cuando pertenecen al usuario autenticado.
--
-- USING comprueba la propiedad del archivo existente.
-- WITH CHECK comprueba que el archivo actualizado
-- siga perteneciendo al mismo usuario.

CREATE POLICY "Usuario actualiza su avatar"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
);


-- Se elimina la política anterior de eliminación.

DROP POLICY IF EXISTS "Usuario elimina su avatar"
ON storage.objects;

-- Permite eliminar únicamente los avatares que pertenecen
-- al usuario autenticado.

CREATE POLICY "Usuario elimina su avatar"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
);


-- ============================================================
-- 9. ALMACENAMIENTO DE IMÁGENES DEL REGLAMENTO
-- ============================================================

-- Se crea el bucket rule-images para guardar las imágenes
-- utilizadas en el catálogo de reglas viales.
--
-- file_size_limit = 5242880 establece un límite de 5 MB.
-- allowed_mime_types determina los formatos de imagen permitidos:
-- JPEG, PNG, WebP y GIF.
--
-- ON CONFLICT permite actualizar la configuración del bucket
-- si ya existe uno con el mismo identificador.

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'rule-images',
    'rule-images',
    true,
    5242880,
    ARRAY['image/jpeg','image/png','image/webp','image/gif']
)
ON CONFLICT (id)
DO UPDATE SET
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY[
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif'
    ];


-- Elimina la política anterior de consulta de imágenes.

DROP POLICY IF EXISTS "Imágenes del reglamento visibles"
ON storage.objects;

-- Permite que las imágenes del reglamento puedan visualizarse
-- públicamente desde el catálogo.

CREATE POLICY "Imágenes del reglamento visibles"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'rule-images');


-- Elimina la política anterior de carga de imágenes.

DROP POLICY IF EXISTS "Administrador sube imágenes del reglamento"
ON storage.objects;

-- Autoriza exclusivamente a los administradores a subir
-- imágenes al bucket rule-images.

CREATE POLICY "Administrador sube imágenes del reglamento"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'rule-images'
    AND public.es_administrador()
);


-- Elimina la política anterior de actualización.

DROP POLICY IF EXISTS "Administrador actualiza imágenes del reglamento"
ON storage.objects;

-- Permite que los administradores actualicen las imágenes.
-- La condición se verifica tanto antes como después del cambio.

CREATE POLICY "Administrador actualiza imágenes del reglamento"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'rule-images'
    AND public.es_administrador()
)
WITH CHECK (
    bucket_id = 'rule-images'
    AND public.es_administrador()
);


-- Elimina la política anterior de eliminación.

DROP POLICY IF EXISTS "Administrador elimina imágenes del reglamento"
ON storage.objects;

-- Permite que los administradores eliminen imágenes
-- almacenadas en el bucket del reglamento.

CREATE POLICY "Administrador elimina imágenes del reglamento"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'rule-images'
    AND public.es_administrador()
);


-- ============================================================
-- 10. GESTIÓN ADMINISTRATIVA DE CONDUCTORES
-- ============================================================

-- Se agrega la columna activo a profiles.
-- BOOLEAN permite almacenar TRUE o FALSE.
-- NOT NULL obliga a que el campo tenga un valor.
-- DEFAULT true establece que las nuevas cuentas estén activas
-- de manera predeterminada.

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true;


-- Esta función permite que un administrador actualice
-- el nombre de un conductor.
--
-- Recibe dos parámetros:
-- p_perfil_id: identificador del perfil que se modificará.
-- p_nombre: nuevo nombre del conductor.
--
-- RETURNS VOID indica que no devuelve un resultado.
-- LANGUAGE plpgsql permite utilizar instrucciones de control
-- como IF, THEN y RAISE EXCEPTION.

CREATE OR REPLACE FUNCTION public.admin_actualizar_conductor(
    p_perfil_id UUID,
    p_nombre TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN

    -- Comprueba que la persona que ejecuta la función
    -- tenga permisos de administrador.
    -- Si no los tiene, interrumpe la operación y genera un error.

    IF NOT public.es_administrador() THEN
        RAISE EXCEPTION 'Solo administración puede editar conductores.';
    END IF;

    -- Comprueba que el nombre recibido no sea nulo
    -- ni esté formado únicamente por espacios.

    IF p_nombre IS NULL OR LENGTH(TRIM(p_nombre)) = 0 THEN
        RAISE EXCEPTION 'El nombre es obligatorio.';
    END IF;

    -- UPDATE modifica el nombre del perfil seleccionado.
    -- TRIM elimina espacios al inicio y al final.
    -- Las condiciones limitan la modificación a perfiles
    -- de conductores que continúan activos.

    UPDATE public.profiles
    SET nombre = TRIM(p_nombre)
    WHERE id = p_perfil_id
      AND rol = 'Conductor'
      AND activo = true;

    -- FOUND indica si la instrucción anterior encontró
    -- y modificó algún registro.
    -- Si no encontró uno, se genera un mensaje de error.

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No se encontró un conductor activo.';
    END IF;

END;
$$;


-- Esta función realiza una desactivación lógica del conductor.
-- No elimina físicamente su cuenta ni su historial.
--
-- Recibe el identificador del perfil que se desea desactivar.

CREATE OR REPLACE FUNCTION public.admin_desactivar_conductor(
    p_perfil_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN

    -- Verifica que la operación sea solicitada
    -- por un usuario con permisos administrativos.

    IF NOT public.es_administrador() THEN
        RAISE EXCEPTION 'Solo administración puede eliminar conductores del listado.';
    END IF;

    -- Cambia el campo activo a FALSE.
    -- De esta manera, el conductor deja de estar activo
    -- en el listado, pero se conserva su información.

    UPDATE public.profiles
    SET activo = false
    WHERE id = p_perfil_id
      AND rol = 'Conductor'
      AND activo = true;

    -- Comprueba que se haya encontrado un conductor activo.

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No se encontró un conductor activo.';
    END IF;

END;
$$;


-- Retira los permisos generales de ejecución de ambas funciones.

REVOKE ALL ON FUNCTION public.admin_actualizar_conductor(UUID, TEXT)
FROM public;

REVOKE ALL ON FUNCTION public.admin_desactivar_conductor(UUID)
FROM public;

-- Concede permiso para ejecutarlas a usuarios autenticados.
-- La validación del rol de administrador se realiza dentro
-- de cada función.

GRANT EXECUTE ON FUNCTION public.admin_actualizar_conductor(UUID, TEXT)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.admin_desactivar_conductor(UUID)
TO authenticated;


-- ============================================================
-- 11. TABLAS PARA LAS FUNCIONES DEL CONDUCTOR
-- ============================================================

-- Se agrega respuesta_correcta a la tabla de respuestas.
-- Esta columna permite almacenar el dato de la respuesta
-- correcta asociada a una pregunta.

ALTER TABLE public.respuestas_evaluacion
ADD COLUMN IF NOT EXISTS respuesta_correcta TEXT;


-- CREATE TABLE crea una tabla nueva.
-- IF NOT EXISTS evita crearla nuevamente si ya existe.
--
-- reglas_guardadas almacena las reglas que cada usuario
-- decide guardar como favoritas.
--
-- usuario_id relaciona el registro con profiles.
-- reglamento_id relaciona el registro con reglamento.
-- REFERENCES establece las relaciones entre tablas.
-- ON DELETE CASCADE elimina el registro relacionado cuando
-- se elimina el registro principal correspondiente.
--
-- created_at almacena la fecha y hora de creación.
-- DEFAULT now() asigna automáticamente la fecha actual.
-- PRIMARY KEY establece una clave primaria compuesta
-- para impedir guardar dos veces la misma regla para el usuario.

CREATE TABLE IF NOT EXISTS public.reglas_guardadas (
    usuario_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reglamento_id BIGINT NOT NULL REFERENCES public.reglamento(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, reglamento_id)
);


-- checklists_vehiculo almacena la lista de verificaciones
-- que realiza cada conductor antes de utilizar su vehículo.
--
-- usuario_id funciona como clave primaria y relación con profiles.
-- items utiliza un arreglo de números enteros para guardar
-- los elementos marcados del checklist.
-- DEFAULT '{}' establece un arreglo vacío al crear el registro.
-- updated_at registra la última fecha de actualización.

CREATE TABLE IF NOT EXISTS public.checklists_vehiculo (
    usuario_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    items INTEGER[] NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- reportes_riesgo almacena los reportes de situaciones
-- que pueden representar un peligro en la vía pública.
--
-- id es un identificador numérico autogenerado.
-- usuario_id identifica a quien realizó el reporte.
-- tipo describe la clase de riesgo.
-- ubicacion almacena el lugar señalado.
-- descripcion contiene los detalles del incidente.
-- imagen_url permite guardar una fotografía; puede quedar vacía.
-- created_at registra cuándo se creó el reporte.

CREATE TABLE IF NOT EXISTS public.reportes_riesgo (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    ubicacion TEXT NOT NULL,
    descripcion TEXT NOT NULL,
    imagen_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================
-- 12. POLÍTICAS RLS PARA LAS TABLAS DEL CONDUCTOR
-- ============================================================

-- Activa RLS en las tablas de reglas guardadas,
-- checklist del vehículo y reportes de riesgo.

ALTER TABLE public.reglas_guardadas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklists_vehiculo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reportes_riesgo ENABLE ROW LEVEL SECURITY;


-- Elimina la política anterior de reglas guardadas.

DROP POLICY IF EXISTS "Usuario administra sus reglas guardadas"
ON public.reglas_guardadas;

-- FOR ALL permite las operaciones de consulta, inserción,
-- modificación y eliminación.
--
-- USING verifica que el registro pertenezca al usuario.
-- WITH CHECK evita que se inserten o modifiquen registros
-- asociados a otro usuario.

CREATE POLICY "Usuario administra sus reglas guardadas"
ON public.reglas_guardadas
FOR ALL
TO authenticated
USING (usuario_id = auth.uid())
WITH CHECK (usuario_id = auth.uid());


-- Elimina la política anterior del checklist.

DROP POLICY IF EXISTS "Usuario administra su checklist"
ON public.checklists_vehiculo;

-- Permite que cada usuario administre su propio checklist,
-- sin acceder al checklist de otras cuentas.

CREATE POLICY "Usuario administra su checklist"
ON public.checklists_vehiculo
FOR ALL
TO authenticated
USING (usuario_id = auth.uid())
WITH CHECK (usuario_id = auth.uid());


-- Elimina la política anterior de consulta de reportes.

DROP POLICY IF EXISTS "Usuario consulta sus reportes"
ON public.reportes_riesgo;

-- Permite que cada usuario consulte solamente los reportes
-- que están asociados con su identificador de sesión.

CREATE POLICY "Usuario consulta sus reportes"
ON public.reportes_riesgo
FOR SELECT
TO authenticated
USING (usuario_id = auth.uid());


-- Elimina la política anterior de creación de reportes.

DROP POLICY IF EXISTS "Usuario crea sus reportes"
ON public.reportes_riesgo;

-- Permite insertar un reporte únicamente cuando el usuario_id
-- del nuevo registro coincide con el usuario autenticado.

CREATE POLICY "Usuario crea sus reportes"
ON public.reportes_riesgo
FOR INSERT
TO authenticated
WITH CHECK (usuario_id = auth.uid());


-- ============================================================
-- 13. PERMISOS PARA LAS TABLAS DEL CONDUCTOR
-- ============================================================

-- Concede permisos de consulta, inserción y eliminación
-- sobre las reglas guardadas.

GRANT SELECT, INSERT, DELETE
ON public.reglas_guardadas TO authenticated;

-- Concede permisos para consultar, insertar y actualizar
-- los elementos del checklist.

GRANT SELECT, INSERT, UPDATE
ON public.checklists_vehiculo TO authenticated;

-- Permite consultar y registrar reportes de riesgo.

GRANT SELECT, INSERT
ON public.reportes_riesgo TO authenticated;

-- Concede acceso a la secuencia que genera los identificadores
-- automáticos de los reportes.

GRANT USAGE, SELECT
ON SEQUENCE public.reportes_riesgo_id_seq TO authenticated;

-- Se concede nuevamente permiso de consulta e inserción
-- sobre las respuestas de las evaluaciones.

GRANT SELECT, INSERT
ON public.respuestas_evaluacion TO authenticated;


-- ============================================================
-- 14. CONSULTA DE RESPUESTAS DE LAS EVALUACIONES
-- ============================================================

-- Se elimina la política anterior si existe.

DROP POLICY IF EXISTS "Usuario consulta respuestas de sus intentos"
ON public.respuestas_evaluacion;

-- Esta política permite consultar las respuestas asociadas
-- únicamente a las evaluaciones del usuario autenticado.
--
-- EXISTS comprueba que exista una evaluación relacionada.
-- La subconsulta busca el intento en evaluaciones.
-- e.id = evaluacion_id relaciona la respuesta con su evaluación.
-- e.usuario_id = auth.uid() verifica que el intento pertenezca
-- al usuario que inició sesión.

CREATE POLICY "Usuario consulta respuestas de sus intentos"
ON public.respuestas_evaluacion
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.evaluaciones e
        WHERE e.id = evaluacion_id
          AND e.usuario_id = auth.uid()
    )
);


-- ============================================================
-- 15. ALMACENAMIENTO DE FOTOGRAFÍAS DE REPORTES VIALES
-- ============================================================

-- Se crea el bucket risk-reports para almacenar fotografías
-- que pueden adjuntarse a los reportes de riesgos.
--
-- El tamaño máximo permitido es de 5 MB.
-- Los formatos aceptados son JPEG, PNG y WebP.

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'risk-reports',
    'risk-reports',
    true,
    5242880,
    ARRAY['image/jpeg','image/png','image/webp']
)
ON CONFLICT (id)
DO UPDATE SET
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY[
        'image/jpeg',
        'image/png',
        'image/webp'
    ];


-- Se elimina la política anterior de consulta de fotografías.

DROP POLICY IF EXISTS "Fotos de reportes visibles"
ON storage.objects;

-- Permite visualizar las fotografías almacenadas
-- en el bucket de reportes.

CREATE POLICY "Fotos de reportes visibles"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'risk-reports');


-- Se elimina la política anterior de carga de fotografías.

DROP POLICY IF EXISTS "Usuario sube foto de su reporte"
ON storage.objects;

-- Permite que el usuario autenticado suba fotografías
-- únicamente dentro de su propia carpeta del bucket.
--
-- Se comprueba que el archivo pertenezca a risk-reports
-- y que su primera carpeta coincida con auth.uid().

CREATE POLICY "Usuario sube foto de su reporte"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'risk-reports'
    AND (storage.foldername(name))[1] = auth.uid()::text
);


-- ============================================================
-- 16. ADMINISTRACIÓN DE REPORTES VIALES
-- ============================================================

-- Se agrega la columna estado a los reportes.
-- TEXT permite almacenar el estado como una cadena.
-- NOT NULL obliga a que todos los reportes tengan un estado.
-- DEFAULT 'Pendiente' asigna ese valor cuando no se especifica
-- otro durante la inserción.

ALTER TABLE public.reportes_riesgo
ADD COLUMN IF NOT EXISTS estado TEXT NOT NULL DEFAULT 'Pendiente';


-- Se elimina la política administrativa de consulta anterior.

DROP POLICY IF EXISTS "Administrador consulta todos los reportes"
ON public.reportes_riesgo;

-- Permite que los administradores consulten todos los reportes,
-- sin limitar la consulta a los que ellos mismos crearon.

CREATE POLICY "Administrador consulta todos los reportes"
ON public.reportes_riesgo
FOR SELECT
TO authenticated
USING (public.es_administrador());


-- Se elimina la política administrativa de actualización anterior.

DROP POLICY IF EXISTS "Administrador actualiza estado de reportes"
ON public.reportes_riesgo;

-- Permite a los administradores actualizar los registros
-- de reportes de riesgo.
--
-- USING valida el permiso sobre el registro existente.
-- WITH CHECK valida que el registro actualizado siga cumpliendo
-- la condición de acceso administrativo.

CREATE POLICY "Administrador actualiza estado de reportes"
ON public.reportes_riesgo
FOR UPDATE
TO authenticated
USING (public.es_administrador())
WITH CHECK (public.es_administrador());


-- Concede permiso de actualización sobre la tabla
-- a los usuarios autenticados.
-- La política RLS sigue controlando qué registros pueden modificar.

GRANT UPDATE ON public.reportes_riesgo TO authenticated;


-- ============================================================
-- 17. BLOQUE ADICIONAL DE ACTUALIZACIÓN DE REPORTES
-- ============================================================

-- Este bloque conserva la actualización adicional que aparece
-- en el archivo SQL original.
--
-- IF NOT EXISTS evita agregar nuevamente la columna estado
-- si ya fue creada en el apartado anterior.

ALTER TABLE public.reportes_riesgo
ADD COLUMN IF NOT EXISTS estado TEXT NOT NULL DEFAULT 'Pendiente';


-- Se elimina y vuelve a crear la política de consulta
-- administrativa para conservar su definición.

DROP POLICY IF EXISTS "Administrador consulta todos los reportes"
ON public.reportes_riesgo;

CREATE POLICY "Administrador consulta todos los reportes"
ON public.reportes_riesgo
FOR SELECT
TO authenticated
USING (public.es_administrador());


-- Se elimina y vuelve a crear la política de actualización
-- administrativa de los reportes.

DROP POLICY IF EXISTS "Administrador actualiza estado de reportes"
ON public.reportes_riesgo;

CREATE POLICY "Administrador actualiza estado de reportes"
ON public.reportes_riesgo
FOR UPDATE
TO authenticated
USING (public.es_administrador())
WITH CHECK (public.es_administrador());


-- Concede permisos de consulta, inserción y actualización
-- sobre los reportes a los usuarios autenticados.
--
-- Las políticas RLS continúan determinando qué registros
-- puede consultar o modificar cada usuario.

GRANT SELECT, INSERT, UPDATE
ON public.reportes_riesgo TO authenticated;

