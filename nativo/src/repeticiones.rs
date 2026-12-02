//! Repetición instantánea (igual que servidor/repeticiones.mjs): clips de vídeo de cada intento.
//!   PUT    /api/meets/:id/repeticion/:clave   sube el clip (video/webm o video/mp4, ≤ 40 MB). Organizador o código de jueces (X-Codigo-Juez).
//!   GET    /api/meets/:id/repeticion/:clave   el vídeo.        DELETE: lo borra (organizador).
//!   GET    /api/meets/:id/repeticiones        lista pública, los más nuevos primero.
//! clave = <aid>_<lev>_<n>. Se guarda en <datos>/repeticiones/<meet>/<clave>.webm|mp4.
use crate::acceso::iguales;
use crate::api::*;
use crate::js::es_id_seguro;
use crate::validar::*;
use axum::body::Body;
use axum::http::{HeaderValue, Method, Response, StatusCode, header};
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

const MAX_BYTES: usize = 40 * 1024 * 1024;
const MAX_POR_MEET: usize = 300;

struct Clip {
    clave: String,
    aid: String,
    lev: String,
    n: u8,
    ext: &'static str,
    bytes: u64,
    ts: u64,
    archivo: PathBuf,
}

/// «<aid>_<lev>_<n>» → (aid, lev, n).
fn parsear_clave(c: &str) -> Option<(String, String, u8)> {
    let mut it = c.split('_');
    let (aid, lev, n) = (it.next()?, it.next()?, it.next()?);
    if it.next().is_some() || !es_id_seguro(aid) || !matches!(lev, "S" | "B" | "D") || !matches!(n, "0" | "1" | "2") {
        return None;
    }
    Some((aid.to_string(), lev.to_string(), n.parse().ok()?))
}

fn listar(dir: &Path) -> Vec<Clip> {
    let mut out = vec![];
    let Ok(rd) = std::fs::read_dir(dir) else { return out };
    for e in rd.filter_map(|e| e.ok()) {
        let f = e.file_name().to_string_lossy().to_string();
        let (base, ext) = if let Some(b) = f.strip_suffix(".webm") { (b, "webm") } else if let Some(b) = f.strip_suffix(".mp4") { (b, "mp4") } else { continue };
        let Some((aid, lev, n)) = parsear_clave(base) else { continue };
        let Ok(md) = e.metadata() else { continue };
        let ts = md.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0);
        out.push(Clip { clave: base.to_string(), aid, lev, n, ext, bytes: md.len(), ts, archivo: e.path() });
    }
    out.sort_by(|a, b| b.ts.cmp(&a.ts));
    out
}

fn tipo(ext: &str) -> &'static str {
    if ext == "mp4" { "video/mp4" } else { "video/webm" }
}

/// Firma del contenedor: EBML (WebM) o «ftyp» en el byte 4 (MP4).
fn firma_ok(b: &[u8], ext: &str) -> bool {
    if ext == "webm" { b.len() > 4 && b[..4] == [0x1a, 0x45, 0xdf, 0xa3] } else { b.len() > 8 && &b[4..8] == b"ftyp" }
}

pub async fn atender(ctx: &mut Ctx) -> R<Option<Response<Body>>> {
    let p = ctx.partes.clone();
    if p.first().map(String::as_str) != Some("meets") || !matches!(p.get(2).map(String::as_str), Some("repeticion" | "repeticiones")) {
        return Ok(None);
    }
    let id = p[1].clone();
    if !es_id_seguro(&id) {
        return mal(404, "No encuentro ese meet");
    }
    let m = ctx.meet_visible(&id)?;
    let dir = ctx.app.datos.join("repeticiones").join(&id);
    let metodo = ctx.metodo.clone();
    if p[2] == "repeticiones" {
        if p.len() != 3 {
            return mal(404, "Ruta desconocida");
        }
        if metodo != Method::GET {
            return mal(405, "Método no permitido");
        }
        let l: Vec<Value> = listar(&dir).iter().map(|c| json!({"clave": c.clave, "aid": c.aid, "lev": c.lev, "n": c.n, "tipo": tipo(c.ext), "bytes": c.bytes, "ts": c.ts})).collect();
        return Ok(Some(json_resp(200, &json!({"ok": true, "repeticiones": l}))));
    }
    let clave = p.get(3).cloned().unwrap_or_default();
    let Some((aid, _, _)) = parsear_clave(&clave).filter(|_| p.len() == 4) else { return mal(400, "Clave de repetición no válida") };
    let previos = || listar(&dir).into_iter().filter(|c| c.clave == clave).collect::<Vec<_>>();
    if metodo == Method::GET || metodo == Method::HEAD {
        let Some(c) = previos().into_iter().next() else { return mal(404, "No hay repetición de ese intento") };
        let cuerpo = if metodo == Method::HEAD { vec![] } else { std::fs::read(&c.archivo).map_err(|_| err(404, "No hay repetición de ese intento"))? };
        let mut r = Response::new(Body::from(cuerpo));
        *r.status_mut() = StatusCode::OK;
        let h = r.headers_mut();
        h.insert(header::CONTENT_TYPE, HeaderValue::from_static(tipo(c.ext)));
        h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
        h.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
        return Ok(Some(r));
    }
    if metodo == Method::DELETE {
        ctx.requiere_org()?;
        let x = previos();
        if x.is_empty() {
            return mal(404, "No hay repetición de ese intento");
        }
        for c in x {
            let _ = std::fs::remove_file(c.archivo);
        }
        return Ok(Some(json_resp(200, &json!({"ok": true}))));
    }
    if metodo != Method::PUT {
        return mal(405, "Método no permitido");
    }
    let codigo = ctx.headers.get("x-codigo-juez").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    let real = m["privado"]["codigoJuez"].as_str().unwrap_or("");
    if !ctx.org && !(!codigo.is_empty() && !real.is_empty() && iguales(&codigo, real)) {
        return mal(403, "Hace falta el PIN de organizador o el código de jueces para subir repeticiones.");
    }
    let ct = ctx.headers.get(header::CONTENT_TYPE).and_then(|v| v.to_str().ok()).unwrap_or("").split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    let ext = match ct.as_str() { "video/webm" => "webm", "video/mp4" => "mp4", _ => return mal(415, "El vídeo debe ser video/webm o video/mp4") };
    if !m["atletas"].as_array().is_some_and(|a| a.iter().any(|x| x["id"] == aid.as_str())) {
        return mal(404, "No encuentro ese atleta");
    }
    let cuerpo = ctx.bytes(MAX_BYTES).await?;
    if !firma_ok(&cuerpo, ext) {
        return mal(400, "El archivo no parece un vídeo válido");
    }
    std::fs::create_dir_all(&dir).map_err(|_| err(500, "No se pudo guardar"))?;
    let destino = dir.join(format!("{clave}.{ext}"));
    let tmp = dir.join(format!("{clave}.{ext}.tmp"));
    std::fs::write(&tmp, &cuerpo).and_then(|_| std::fs::rename(&tmp, &destino)).map_err(|_| err(500, "No se pudo guardar"))?;
    for c in previos() {
        if c.archivo != destino {
            let _ = std::fs::remove_file(c.archivo);
        }
    }
    for c in listar(&dir).into_iter().skip(MAX_POR_MEET) {
        let _ = std::fs::remove_file(c.archivo);
    }
    Ok(Some(json_resp(200, &json!({"ok": true, "clave": clave, "tipo": tipo(ext), "bytes": cuerpo.len()}))))
}
