//! Informe oficial del meet (igual que servidor/informe.mjs).
//!   PUT  /api/meets/:id/informe.pdf   application/pdf (≤ 12 MB, empieza por %PDF-). Solo el organizador.
//!   GET  /api/meets/:id/informe.pdf   el PDF (público, como el meet). HEAD: ¿existe?   DELETE: lo quita (organizador).
use crate::api::*;
use crate::js::es_id_seguro;
use crate::validar::*;
use axum::body::Body;
use axum::http::{HeaderValue, Method, Response, StatusCode, header};
use serde_json::json;

const MAX_BYTES: usize = 12 * 1024 * 1024;

pub async fn atender(ctx: &mut Ctx) -> R<Option<Response<Body>>> {
    let p = ctx.partes.clone();
    if p.len() != 3 || p[0] != "meets" || p[2] != "informe.pdf" {
        return Ok(None);
    }
    let id = p[1].clone();
    if !es_id_seguro(&id) {
        return mal(404, "No encuentro ese meet");
    }
    ctx.meet_visible(&id)?;
    let archivo = ctx.app.datos.join("informes").join(format!("{id}.pdf"));
    let metodo = ctx.metodo.clone();
    if metodo == Method::GET || metodo == Method::HEAD {
        if !archivo.exists() {
            return mal(404, "Este meet aún no tiene informe oficial");
        }
        let cuerpo = std::fs::read(&archivo).map_err(|_| err(404, "Este meet aún no tiene informe oficial"))?;
        let largo = cuerpo.len();
        let mut r = Response::new(Body::from(if metodo == Method::HEAD { vec![] } else { cuerpo }));
        *r.status_mut() = StatusCode::OK;
        let h = r.headers_mut();
        h.insert(header::CONTENT_TYPE, HeaderValue::from_static("application/pdf"));
        if metodo == Method::HEAD {
            h.insert(header::CONTENT_LENGTH, HeaderValue::from(largo));
        }
        h.insert(header::CONTENT_DISPOSITION, HeaderValue::from_str(&format!("inline; filename=\"{id}-informe-oficial.pdf\"")).unwrap());
        h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
        h.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
        return Ok(Some(r));
    }
    if metodo != Method::PUT && metodo != Method::DELETE {
        return mal(405, "Método no permitido");
    }
    ctx.requiere_org()?;
    if metodo == Method::DELETE {
        let _ = std::fs::remove_file(&archivo);
        return Ok(Some(json_resp(200, &json!({"ok": true}))));
    }
    let cuerpo = ctx.bytes(MAX_BYTES).await.map_err(|e| if e.estado == 413 { err(413, "El informe es demasiado grande (máximo 12 MB)") } else { e })?;
    if cuerpo.len() < 8 || &cuerpo[..5] != b"%PDF-" {
        return mal(400, "El archivo no es un PDF");
    }
    let dir = ctx.app.datos.join("informes");
    std::fs::create_dir_all(&dir).map_err(|_| err(500, "No se pudo guardar"))?;
    let tmp = dir.join(format!("{id}.pdf.tmp"));
    std::fs::write(&tmp, &cuerpo).and_then(|_| std::fs::rename(&tmp, &archivo)).map_err(|_| err(500, "No se pudo guardar"))?;
    Ok(Some(json_resp(200, &json!({"ok": true, "bytes": cuerpo.len()}))))
}
