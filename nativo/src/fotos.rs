//! Foto de perfil y canción del último peso muerto (igual que servidor/fotos.mjs).
//!   PUT    /api/meets/:id/foto/:aid     image/jpeg|webp|png (≤ 1 MB). Organizador o cabecera X-Codigo-Coach (código del atleta o de su club).
//!   GET    /api/meets/:id/foto/:aid     la imagen (pública).        DELETE: la quita.
//!   PUT    /api/meets/:id/cancion/:aid  { spotify: URL | spotify:track:id | id | null }: guarda solo el id. DELETE la quita.
use crate::acceso::Limitador;
use crate::api::*;
use crate::declaraciones::{aids_de, codigo_de_texto, leer_coach};
use crate::js::es_id_seguro;
use crate::validar::*;
use axum::body::Body;
use axum::http::{HeaderValue, Method, Response, StatusCode, header};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::sync::OnceLock;

const MAX_BYTES: usize = 1024 * 1024;
const EXTS: [&str; 3] = ["jpg", "webp", "png"];

fn fallos() -> &'static Limitador {
    static L: OnceLock<Limitador> = OnceLock::new();
    L.get_or_init(|| Limitador::nuevo(10, 60000))
}
fn subidas() -> &'static Limitador {
    static L: OnceLock<Limitador> = OnceLock::new();
    L.get_or_init(|| Limitador::nuevo(20, 60000))
}

fn tipo(ext: &str) -> &'static str {
    match ext { "jpg" => "image/jpeg", "webp" => "image/webp", _ => "image/png" }
}

/// Firma real del archivo: no basta con el Content-Type que declara el cliente.
fn firma_ok(b: &[u8], ext: &str) -> bool {
    match ext {
        "jpg" => b.len() > 3 && b[..3] == [0xff, 0xd8, 0xff],
        "png" => b.len() > 8 && &b[1..4] == b"PNG",
        _ => b.len() > 12 && &b[..4] == b"RIFF" && &b[8..12] == b"WEBP",
    }
}

/// Copia por PERFIL (clave = slug_de) en <datos>/fotos/perfiles/<clave>.<ext>. Con documento (meet.privado.documentos[aid], pasado como `doc`)
/// la clave es el hash «doc-…»; sin documento, la vieja (atletaId o nombre+sexo), así que las fotos guardadas antes siguen sirviendo.
fn perfil_archivo(datos: &std::path::Path, slug: &str) -> Option<(&'static str, PathBuf)> {
    let d = datos.join("fotos").join("perfiles");
    EXTS.iter().map(|e| (*e, d.join(format!("{slug}.{e}")))).find(|(_, f)| f.exists())
}
fn slug_perfil(meet: &str, a: &Value, doc: &Value) -> String {
    let docs = if doc.is_object() { json!({ a["id"].as_str().unwrap_or(""): doc }) } else { Value::Null };
    crate::perfiles::slug_de(meet, a, &std::collections::HashMap::new(), &docs)
}
fn guardar_foto_perfil(datos: &std::path::Path, meet: &str, a: &Value, ext: &str, cuerpo: &[u8], doc: &Value) {
    let slug = slug_perfil(meet, a, doc);
    if slug.is_empty() {
        return;
    }
    let d = datos.join("fotos").join("perfiles");
    if std::fs::create_dir_all(&d).is_err() {
        return;
    }
    let tmp = d.join(format!("{slug}.{ext}.tmp"));
    if std::fs::write(&tmp, cuerpo).and_then(|_| std::fs::rename(&tmp, d.join(format!("{slug}.{ext}")))).is_ok() {
        for e in EXTS.iter().filter(|e| **e != ext) {
            let _ = std::fs::remove_file(d.join(format!("{slug}.{e}")));
        }
    }
}
/// Si el atleta no trae foto y su perfil tiene una, la copia a la carpeta del meet y pone `atleta.foto`.
pub fn heredar_foto(datos: &std::path::Path, meet: &str, a: &mut Value, doc: &Value) {
    let aid = a["id"].as_str().unwrap_or("").to_string();
    if a["foto"].as_str().is_some_and(|s| !s.is_empty()) || !es_id_seguro(&aid) || meet == "perfiles" {
        return;
    }
    let slug = slug_perfil(meet, a, doc);
    let Some((ext, f)) = (!slug.is_empty()).then(|| perfil_archivo(datos, &slug)).flatten() else { return };
    let dir = datos.join("fotos").join(meet);
    let Ok(bytes) = std::fs::read(&f) else { return };
    if std::fs::create_dir_all(&dir).is_err() || std::fs::write(dir.join(format!("{aid}.{ext}")), &bytes).is_err() {
        return;
    }
    let hash: String = Sha256::digest(&bytes).iter().take(4).map(|b| format!("{b:02x}")).collect();
    a["foto"] = json!(format!("/api/meets/{meet}/foto/{aid}?v={hash}"));
}

pub async fn atender(ctx: &mut Ctx) -> R<Option<Response<Body>>> {
    let p = ctx.partes.clone();
    let g = |i: usize| p.get(i).map(String::as_str);
    if g(0) == Some("perfiles") && g(2) == Some("foto") && p.len() == 3 && (ctx.metodo == Method::GET || ctx.metodo == Method::HEAD) {
        let Some((ext, f)) = es_id_seguro(&p[1]).then(|| perfil_archivo(&ctx.app.datos, &p[1])).flatten() else { return mal(404, "Este perfil no tiene foto") };
        let cuerpo = if ctx.metodo == Method::HEAD { vec![] } else { std::fs::read(&f).map_err(|_| err(404, "Este perfil no tiene foto"))? };
        let mut r = Response::new(Body::from(cuerpo));
        let h = r.headers_mut();
        h.insert(header::CONTENT_TYPE, HeaderValue::from_static(tipo(ext)));
        h.insert(header::CACHE_CONTROL, HeaderValue::from_static("public, max-age=300"));
        h.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
        return Ok(Some(r));
    }
    if g(0) != Some("meets") || !matches!(g(2), Some("foto" | "cancion")) {
        return Ok(None);
    }
    let id = g(1).unwrap_or("").to_string();
    if !es_id_seguro(&id) {
        return mal(404, "No encuentro ese meet");
    }
    if p.len() != 4 || !es_id_seguro(&p[3]) {
        return mal(400, "Indica el atleta");
    }
    let aid = p[3].clone();
    let es_foto = p[2] == "foto";
    let m = ctx.meet_visible(&id)?;
    if !m["atletas"].as_array().is_some_and(|a| a.iter().any(|x| x["id"] == aid.as_str())) {
        return mal(404, "No encuentro ese atleta");
    }
    let dir = ctx.app.datos.join("fotos").join(&id);
    let archivo = || EXTS.iter().map(|e| (*e, dir.join(format!("{aid}.{e}")))).find(|(_, f)| f.exists());
    let metodo = ctx.metodo.clone();

    if es_foto && (metodo == Method::GET || metodo == Method::HEAD) {
        let Some((ext, f)) = archivo() else { return mal(404, "Este atleta no tiene foto") };
        let cuerpo = if metodo == Method::HEAD { vec![] } else { std::fs::read(&f).map_err(|_| err(404, "Este atleta no tiene foto"))? };
        let mut r = Response::new(Body::from(cuerpo));
        *r.status_mut() = StatusCode::OK;
        let h = r.headers_mut();
        h.insert(header::CONTENT_TYPE, HeaderValue::from_static(tipo(ext)));
        h.insert(header::CACHE_CONTROL, HeaderValue::from_static("public, max-age=31536000, immutable"));
        h.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
        return Ok(Some(r));
    }
    if metodo != Method::PUT && metodo != Method::DELETE {
        return mal(405, "Método no permitido");
    }

    // autorización: organizador o el código del coach (del atleta o de su club)
    if !ctx.org {
        let codigo = codigo_de_texto(ctx.headers.get("x-codigo-coach").and_then(|v| v.to_str().ok()).unwrap_or(""));
        let c = leer_coach(&m);
        let auth = if codigo.is_empty() { Value::Null } else { c["codigos"][codigo.as_str()].clone() };
        if auth.is_null() {
            if !fallos().intentar(&ctx.ip_s()) {
                return mal(429, "Demasiados códigos incorrectos. Espera un minuto.");
            }
            return mal(403, "Hace falta tu código de coach o el PIN de organizador.");
        }
        if !aids_de(&m, &auth).contains(&aid) {
            return mal(403, "Ese atleta no es de tu código");
        }
        if !subidas().intentar(&format!("{}|{}", ctx.ip_s(), codigo)) {
            return mal(429, "Demasiados cambios seguidos. Espera unos segundos.");
        }
    }
    let app = ctx.app.clone();
    let poner = |ctx: &Ctx, f: &dyn Fn(&mut Value)| -> R<()> {
        ctx.guardar(&id, |mm| {
            if let Some(a) = mm["atletas"].as_array_mut().and_then(|l| l.iter_mut().find(|x| x["id"] == aid.as_str())) {
                f(a);
            }
            Ok(())
        })?;
        if let Some(m2) = app.almacen.leer(&id) {
            if let Some(a) = m2["atletas"].as_array().and_then(|l| l.iter().find(|x| x["id"] == aid.as_str())) {
                app.tiempo.emitir(&id, &json!({"tipo": "atleta", "atleta": a}));
            }
        }
        Ok(())
    };
    let quitar = |a: &mut Value, k: &str| {
        if let Some(o) = a.as_object_mut() {
            o.shift_remove(k);
        }
    };

    if !es_foto {
        if metodo == Method::PUT {
            let b = ctx.cuerpo(1024).await?;
            let raw = b["spotify"].as_str().unwrap_or("");
            let sp = if raw.is_empty() { String::new() } else { spotify_id(raw) };
            if !b["spotify"].is_null() && !(raw.is_empty() && b["spotify"].is_string()) && sp.is_empty() {
                return mal(422, "Pega el enlace de una canción de Spotify (open.spotify.com/track/…).");
            }
            poner(ctx, &|a| if sp.is_empty() { quitar(a, "cancion") } else { a["cancion"] = json!({"spotify": sp}) })?;
            return Ok(Some(json_resp(200, &json!({"ok": true, "cancion": if sp.is_empty() { Value::Null } else { json!({"spotify": sp}) }}))));
        }
        poner(ctx, &|a| quitar(a, "cancion"))?;
        return Ok(Some(json_resp(200, &json!({"ok": true, "cancion": null}))));
    }

    if metodo == Method::DELETE {
        if let Some((_, f)) = archivo() {
            let _ = std::fs::remove_file(f);
        }
        poner(ctx, &|a| quitar(a, "foto"))?;
        return Ok(Some(json_resp(200, &json!({"ok": true}))));
    }
    let ct = ctx.headers.get(header::CONTENT_TYPE).and_then(|v| v.to_str().ok()).unwrap_or("").split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    let ext = match ct.as_str() { "image/jpeg" => "jpg", "image/webp" => "webp", "image/png" => "png", _ => return mal(415, "La foto debe ser image/jpeg, image/webp o image/png") };
    let cuerpo = ctx.bytes(MAX_BYTES).await.map_err(|e| if e.estado == 413 { err(413, "La foto es demasiado grande (máximo 1 MB)") } else { e })?;
    if !firma_ok(&cuerpo, ext) {
        return mal(400, "El archivo no parece una imagen válida");
    }
    std::fs::create_dir_all(&dir).map_err(|_| err(500, "No se pudo guardar"))?;
    let destino: PathBuf = dir.join(format!("{aid}.{ext}"));
    let tmp = dir.join(format!("{aid}.{ext}.tmp"));
    std::fs::write(&tmp, &cuerpo).and_then(|_| std::fs::rename(&tmp, &destino)).map_err(|_| err(500, "No se pudo guardar"))?;
    for e in EXTS.iter().filter(|e| **e != ext) {
        let _ = std::fs::remove_file(dir.join(format!("{aid}.{e}")));
    }
    let hash: String = Sha256::digest(&cuerpo).iter().take(4).map(|b| format!("{b:02x}")).collect();
    if let Some(a) = m["atletas"].as_array().and_then(|l| l.iter().find(|x| x["id"] == aid.as_str())) {
        guardar_foto_perfil(&ctx.app.datos, &id, a, ext, &cuerpo, &m["privado"]["documentos"][aid.as_str()]);
    }
    let url = format!("/api/meets/{id}/foto/{aid}?v={hash}");
    poner(ctx, &|a| a["foto"] = json!(url))?;
    Ok(Some(json_resp(200, &json!({"ok": true, "foto": url, "bytes": cuerpo.len()}))))
}
