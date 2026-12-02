//! Enlace de un meet local con su página pública en la nube (igual que servidor/nube.mjs).
//!   GET /api/nube/estado?meet=<id>   { publicado, id, url } (el meet debe ser visible).
//!   PUT /api/nube/meets/:id          (organizador) { id: <id en la nube> | null, url?: <base https> }.
//! El vínculo vive en <datos>/nube.json { url, meets: { <local>: <nube> } }.
use crate::api::*;
use crate::js::es_id_seguro;
use crate::validar::*;
use axum::body::Body;
use axum::http::{Method, Response};
use serde_json::{Map, Value, json};

const BASE: &str = "https://openmeets.web.app";

fn leer(ctx: &Ctx) -> (String, Map<String, Value>) {
    let x: Value = std::fs::read_to_string(ctx.app.datos.join("nube.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null);
    (x["url"].as_str().unwrap_or(BASE).to_string(), x["meets"].as_object().cloned().unwrap_or_default())
}

pub async fn atender(ctx: &mut Ctx) -> R<Option<Response<Body>>> {
    let p = ctx.partes.clone();
    if p.first().map(String::as_str) != Some("nube") {
        return Ok(None);
    }
    if p.len() == 2 && p[1] == "estado" && ctx.metodo == Method::GET {
        let id = ctx.q("meet").unwrap_or("").to_string();
        if !es_id_seguro(&id) {
            return mal(404, "Indica el meet");
        }
        ctx.meet_visible(&id)?;
        let (base, meets) = leer(ctx);
        return Ok(Some(match meets.get(&id).and_then(Value::as_str) {
            Some(n) => json_resp(200, &json!({"publicado": true, "id": n, "url": format!("{}/meets/{}", base.trim_end_matches('/'), n)})),
            None => json_resp(200, &json!({"publicado": false, "id": null, "url": null})),
        }));
    }
    if p.len() == 3 && p[1] == "meets" && ctx.metodo == Method::PUT {
        ctx.requiere_org()?;
        let id = p[2].clone();
        if !es_id_seguro(&id) {
            return mal(404, "No encuentro ese meet");
        }
        ctx.meet_visible(&id)?;
        let b = ctx.cuerpo(1024).await?;
        let (mut base, mut meets) = leer(ctx);
        if let Some(u) = b["url"].as_str() {
            let r = u.strip_prefix("https://").unwrap_or("");
            if r.is_empty() || r.starts_with('/') || u.chars().any(char::is_whitespace) {
                return mal(422, "La dirección de la nube debe empezar por https://");
            }
            base = u.to_string();
        }
        match &b["id"] {
            Value::Null => { meets.remove(&id); }
            Value::String(s) if s.is_empty() => { meets.remove(&id); }
            Value::String(s) if es_id_seguro(s) => { meets.insert(id.clone(), json!(s)); }
            _ => return mal(422, "Indica el id del meet en la nube"),
        }
        let publicado = meets.contains_key(&id);
        let ruta = ctx.app.datos.join("nube.json");
        let tmp = ctx.app.datos.join("nube.json.tmp");
        std::fs::write(&tmp, json!({"url": base, "meets": meets}).to_string()).and_then(|_| std::fs::rename(&tmp, &ruta)).map_err(|_| err(500, "No se pudo guardar"))?;
        return Ok(Some(json_resp(200, &json!({"ok": true, "publicado": publicado}))));
    }
    Ok(None)
}
