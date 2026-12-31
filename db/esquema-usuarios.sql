CREATE TABLE IF NOT EXISTS usuarios (
  identificador TEXT PRIMARY KEY,
  correo TEXT NOT NULL UNIQUE,
  huella_contrasena TEXT NOT NULL,
  sal_contrasena TEXT NOT NULL,
  iteraciones INTEGER NOT NULL,
  nombre_visible TEXT NOT NULL DEFAULT '',
  rol TEXT NOT NULL DEFAULT 'usuario' CHECK (rol IN ('usuario', 'administrador')),
  creado_en TEXT NOT NULL,
  ultimo_acceso_en TEXT,
  bloqueado INTEGER NOT NULL DEFAULT 0,
  bloqueado_en TEXT,
  motivo_bloqueo TEXT NOT NULL DEFAULT '',
  debe_cambiar_contrasena INTEGER NOT NULL DEFAULT 0,
  aparece_en_ranking INTEGER NOT NULL DEFAULT 1,
  foto_perfil TEXT,
  foto_actualizado_en TEXT
);

CREATE TABLE IF NOT EXISTS sesiones (
  identificador TEXT PRIMARY KEY,
  usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE,
  huella_token TEXT NOT NULL UNIQUE,
  dispositivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL,
  caduca_en TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  ultimo_uso_en TEXT
);

CREATE INDEX IF NOT EXISTS sesiones_por_usuario ON sesiones(usuario);
CREATE INDEX IF NOT EXISTS sesiones_por_caducidad ON sesiones(caduca_en);

CREATE TABLE IF NOT EXISTS intentos_acceso (
  identificador INTEGER PRIMARY KEY AUTOINCREMENT,
  clave TEXT NOT NULL,
  exito INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS intentos_por_clave_fecha ON intentos_acceso(clave, creado_en);

CREATE TABLE IF NOT EXISTS canciones (
  usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE,
  artista TEXT NOT NULL,
  titulo TEXT NOT NULL,
  artista_normalizado TEXT NOT NULL,
  titulo_normalizado TEXT NOT NULL,
  portada TEXT NOT NULL DEFAULT '',
  genero TEXT NOT NULL DEFAULT '',
  album TEXT NOT NULL DEFAULT '',
  sello TEXT NOT NULL DEFAULT '',
  anio TEXT NOT NULL DEFAULT '',
  letra TEXT NOT NULL DEFAULT '',
  me_gusta INTEGER NOT NULL DEFAULT 0,
  reproducciones INTEGER NOT NULL DEFAULT 1,
  primera_vez_en TEXT NOT NULL,
  ultima_vez_en TEXT NOT NULL,
  actualizado_en INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario, artista_normalizado, titulo_normalizado)
);

CREATE TABLE IF NOT EXISTS canciones_borradas (
  usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE,
  artista TEXT NOT NULL,
  titulo TEXT NOT NULL,
  artista_normalizado TEXT NOT NULL,
  titulo_normalizado TEXT NOT NULL,
  borrado_en INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario, artista_normalizado, titulo_normalizado)
);

CREATE TABLE IF NOT EXISTS estadisticas (
  usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE,
  dia TEXT NOT NULL,
  segundos_escucha INTEGER NOT NULL DEFAULT 0,
  identificaciones INTEGER NOT NULL DEFAULT 0,
  aciertos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario, dia)
);

CREATE TABLE IF NOT EXISTS ajustes (
  usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE,
  clave TEXT NOT NULL,
  valor TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  PRIMARY KEY (usuario, clave)
);

CREATE TABLE IF NOT EXISTS recuperaciones (
  identificador TEXT PRIMARY KEY,
  usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE,
  huella_token TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL,
  caduca_en TEXT NOT NULL,
  usado_en TEXT
);

CREATE INDEX IF NOT EXISTS recuperaciones_por_usuario ON recuperaciones(usuario);
CREATE INDEX IF NOT EXISTS recuperaciones_por_caducidad ON recuperaciones(caduca_en);

CREATE TABLE IF NOT EXISTS actividad (
  identificador TEXT PRIMARY KEY,
  creado_en TEXT NOT NULL,
  tipo TEXT NOT NULL,
  resultado TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL DEFAULT '',
  actor_correo TEXT NOT NULL DEFAULT '',
  objetivo TEXT NOT NULL DEFAULT '',
  objetivo_correo TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  dispositivo TEXT NOT NULL DEFAULT '',
  detalle TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS actividad_por_creado ON actividad(creado_en);
CREATE INDEX IF NOT EXISTS actividad_por_tipo_creado ON actividad(tipo, creado_en);
CREATE INDEX IF NOT EXISTS actividad_por_objetivo_creado ON actividad(objetivo, creado_en);
CREATE INDEX IF NOT EXISTS actividad_por_actor_creado ON actividad(actor, creado_en);

CREATE TABLE IF NOT EXISTS detecciones (
  identificador TEXT PRIMARY KEY,
  usuario TEXT NOT NULL REFERENCES usuarios(identificador) ON DELETE CASCADE,
  correo TEXT NOT NULL DEFAULT '',
  titulo TEXT NOT NULL,
  artista TEXT NOT NULL,
  clave TEXT NOT NULL,
  genero TEXT NOT NULL DEFAULT '',
  album TEXT NOT NULL DEFAULT '',
  sello TEXT NOT NULL DEFAULT '',
  lanzamiento TEXT NOT NULL DEFAULT '',
  detectado_en TEXT NOT NULL,
  creado_en TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS detecciones_por_detectado ON detecciones(detectado_en);
CREATE INDEX IF NOT EXISTS detecciones_por_usuario_detectado ON detecciones(usuario, detectado_en);
CREATE INDEX IF NOT EXISTS detecciones_por_clave_detectado ON detecciones(clave, detectado_en);
