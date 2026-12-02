//! Validación de meets y atletas (port de web/js/nucleo/validar.js). Trabaja sobre `serde_json::Value`
//! para conservar el mismo JSON (campos, orden y tipos) que escribe el servidor Node.
use crate::js::*;
use serde_json::{Map, Value, json};

pub const LIM_NORMAL: usize = 256 * 1024;
pub const LIM_CANAL: usize = 64 * 1024;
pub const LIM_LOTE: usize = 1024 * 1024;
pub const LIM_IMPORTAR: usize = 8 * 1024 * 1024;
pub const MAX_ATLETAS: usize = 1000;
pub const LEVS: [&str; 3] = ["S", "B", "D"];
/// Equipamiento: las 4 categorías y el 'equipado' de antes (se conserva; se lee según la federación).
pub const EQUIPOS: [&str; 5] = ["raw", "wraps", "single", "multi", "equipado"];
pub fn equipo_ok(v: &Value) -> Option<&str> {
    v.as_str().filter(|s| EQUIPOS.contains(s))
}
pub const POS: [&str; 3] = ["izq", "cen", "der"];
pub const NIVELES_REC: [&str; 5] = ["mundial", "nacional", "ibero", "regional", "otro"];

#[derive(Debug)]
pub struct ErrorApi {
    pub estado: u16,
    pub mensaje: String,
}
pub type R<T> = Result<T, ErrorApi>;
pub fn mal<T>(estado: u16, mensaje: impl Into<String>) -> R<T> {
    Err(ErrorApi { estado, mensaje: mensaje.into() })
}
pub fn err(estado: u16, mensaje: impl Into<String>) -> ErrorApi {
    ErrorApi { estado, mensaje: mensaje.into() }
}

fn nombre_lev(l: &str) -> &'static str {
    match l {
        "S" => "sentadilla",
        "B" => "banca",
        _ => "peso muerto",
    }
}

pub fn limpiar_intento(i: &Value) -> Value {
    if !i.is_object() {
        return json!({"kg": null, "r": null, "rec": false, "alFinal": false});
    }
    let r = match i["r"].as_f64() {
        Some(x) if x == 1.0 => json!(1),
        Some(x) if x == -1.0 => json!(-1),
        _ => Value::Null,
    };
    let rec = if i["rec"] == Value::Bool(true) || i["rec"].as_str().is_some_and(|s| NIVELES_REC.contains(&s)) { i["rec"].clone() } else { Value::Bool(false) };
    let mut o = Map::new();
    o.insert("kg".into(), nv_opt(num(&i["kg"], 0.0, 1000.0)));
    o.insert("r".into(), r);
    o.insert("rec".into(), rec.clone());
    o.insert("alFinal".into(), Value::Bool(truthy(&i["alFinal"])));
    if rec == "otro" && !txt(&i["recTexto"], 40).is_empty() {
        o.insert("recTexto".into(), json!(txt(&i["recTexto"], 40)));
    }
    if i.get("cambios").is_some() {
        o.insert("cambios".into(), nv(num(&i["cambios"], 0.0, 99.0).unwrap_or(0.0)));
    }
    if let Some(h) = i["historial"].as_array() {
        let desde = h.len().saturating_sub(30);
        let lista: Vec<Value> = h[desde..].iter().filter(|x| x.is_object()).map(|h| {
            json!({
                "ts": nv(num(&h["ts"], 0.0, 9e15).unwrap_or(0.0)),
                "de": h["de"].clone(), "a": h["a"].clone(),
                "motivo": txt(&h["motivo"], 120), "por": txt(&h["por"], 60),
            })
        }).collect();
        o.insert("historial".into(), Value::Array(lista));
    }
    if i["extra"] == Value::Bool(true) {
        o.insert("extra".into(), Value::Bool(true));
    }
    if i["jurado"].is_object() {
        let j = &i["jurado"];
        o.insert("jurado".into(), json!({"antes": if j["antes"].as_f64() == Some(1.0) { 1 } else { -1 }, "motivo": txt(&j["motivo"], 120), "ts": nv(num(&j["ts"], 0.0, 9e15).unwrap_or(0.0))}));
    }
    Value::Object(o)
}

pub const MODOS_COMBO: [&str; 5] = ["normal", "ambos", "izq", "der", "personalizado"];

/// Comborack por levantamiento (igual que limpiarComborack de validar.js): 'normal' no se guarda.
pub fn limpiar_comborack(c: &Value) -> Map<String, Value> {
    let mut o = Map::new();
    for l in ["S", "B"] {
        let x = &c[l];
        if !x.is_object() {
            continue;
        }
        let mut e = Map::new();
        // abatir el comborack: solo sentadilla; en banca solo la altura de los seguros
        let modo = x["modo"].as_str().filter(|m| l == "S" && MODOS_COMBO.contains(m) && *m != "normal");
        if let Some(m) = modo {
            e.insert("modo".into(), json!(m));
            let t = txt(&x["texto"], 40);
            if m == "personalizado" && !t.is_empty() {
                e.insert("texto".into(), json!(t));
            }
        }
        if l == "B" {
            if let Some(s) = num(&x["seg"], 0.0, 99.0) {
                e.insert("seg".into(), nv(s));
            }
        }
        if !e.is_empty() {
            o.insert(l.into(), Value::Object(e));
        }
    }
    o
}

pub fn limpiar_atleta(a: &Value, id: Option<&str>) -> R<Value> {
    if !a.is_object() {
        return mal(400, "Atleta no válido");
    }
    let aid = match id {
        Some(s) => s.to_string(),
        None => a["id"].as_str().unwrap_or("").to_string(),
    };
    if !es_id_seguro(&aid) {
        return mal(400, "El identificador del atleta solo puede llevar a-z, 0-9 y guiones");
    }
    let mut intentos = Map::new();
    for l in LEVS {
        let lista: Vec<Value> = a["intentos"][l].as_array().map(|v| v.iter().take(4).map(limpiar_intento).collect()).unwrap_or_default();
        intentos.insert(l.into(), Value::Array(lista));
    }
    let division = txt(&a["division"], 40);
    let mut o = Map::new();
    o.insert("id".into(), json!(aid));
    o.insert("nombre".into(), json!(txt(&a["nombre"], 80)));
    o.insert("sexo".into(), json!(if a["sexo"] == "F" { "F" } else { "M" }));
    let nac = fecha(&a["nacimiento"]);
    o.insert("nacimiento".into(), if nac.is_empty() { Value::Null } else { json!(nac) });
    o.insert("club".into(), json!(txt(&a["club"], 80)));
    o.insert("division".into(), json!(if division.is_empty() { "Open".to_string() } else { division }));
    o.insert("equipamiento".into(), json!(equipo_ok(&a["equipamiento"]).unwrap_or("raw")));
    o.insert("peso".into(), nv_opt(num(&a["peso"], 0.0, 500.0)));
    o.insert("clase".into(), json!(txt(&a["clase"], 12)));
    o.insert("plataforma".into(), json!(txt(&a["plataforma"], 40)));
    o.insert("sesion".into(), json!(txt_s(&js_string_vacio(&a["sesion"]), 20)));
    o.insert("grupo".into(), json!(txt_s(&js_string_vacio(&a["grupo"]), 20)));
    o.insert("lote".into(), nv_opt(num(&a["lote"], 0.0, 9999.0)));
    o.insert("rack".into(), json!({"S": nv_opt(num(&a["rack"]["S"], 0.0, 99.0)), "B": nv_opt(num(&a["rack"]["B"], 0.0, 99.0))}));
    o.insert("intentos".into(), Value::Object(intentos));
    if let Some(l) = a["levantes"].as_array() {
        // modalidad: en orden S, B, D y sin repetir; vacío = sin campo (hace los tres)
        let v: Vec<Value> = LEVS.iter().filter(|s| l.iter().any(|x| x == *s)).map(|s| json!(s)).collect();
        if !v.is_empty() {
            o.insert("levantes".into(), Value::Array(v));
        }
    }
    if a.get("pais").is_some() {
        o.insert("pais".into(), json!(txt(&a["pais"], 60)));
    }
    if a.get("foto").is_some() {
        let u = url_http(&a["foto"]);
        o.insert("foto".into(), json!(if u.is_empty() { foto_subida(&a["foto"], &aid) } else { u }));
    }
    let sp = spotify_id(a["cancion"]["spotify"].as_str().unwrap_or(""));
    if !sp.is_empty() {
        o.insert("cancion".into(), json!({"spotify": sp}));
    }
    if id_seguro(&a["atletaId"]) {
        o.insert("atletaId".into(), a["atletaId"].clone());
    }
    if a.get("notas").is_some() {
        o.insert("notas".into(), json!(txt(&a["notas"], 500)));
    }
    if let Some(l) = a["divisionesExtra"].as_array() {
        let mut v: Vec<Value> = vec![];
        for c in l.iter().take(30).map(|c| txt(c, 24)).filter(|c| !c.is_empty()) {
            if !v.iter().any(|x| x == &json!(c)) {
                v.push(json!(c));
            }
        }
        o.insert("divisionesExtra".into(), Value::Array(v));
    }
    if let Some(e) = a["estado"].as_str().filter(|e| *e == "retirado" || *e == "no_presentado") {
        o.insert("estado".into(), json!(e));
    }
    if a["comborack"].is_object() {
        let c = limpiar_comborack(&a["comborack"]);
        if !c.is_empty() {
            o.insert("comborack".into(), Value::Object(c));
        }
    }
    if a["pesaje"].is_object() {
        let p = &a["pesaje"];
        o.insert("pesaje".into(), json!({"hora": nv(num(&p["hora"], 0.0, 9e15).unwrap_or(0.0)), "por": txt(&p["por"], 60), "equipo": truthy(&p["equipo"]), "licencia": truthy(&p["licencia"])}));
    }
    Ok(Value::Object(o))
}

/// Regla de barra: kg + levantamientos + filtros opcionales. None si el peso no vale.
fn limpiar_regla_barra(r: &Value) -> Option<Value> {
    let kg = num(&r["kg"], 5.0, 50.0)?;
    let lista = |v: &Value, n: usize, m: usize| -> Vec<Value> {
        let mut out: Vec<Value> = vec![];
        for x in v.as_array().map(|a| a.iter().take(n).collect::<Vec<_>>()).unwrap_or_default() {
            let s = txt_s(&js_string_vacio(x), m);
            if !s.is_empty() && !out.iter().any(|y| y == &json!(s)) {
                out.push(json!(s));
            }
        }
        out
    };
    let mut levs: Vec<Value> = LEVS.iter().filter(|l| r["levs"].as_array().is_some_and(|a| a.iter().any(|x| x == *l))).map(|l| json!(l)).collect();
    if levs.is_empty() {
        levs = LEVS.iter().map(|l| json!(l)).collect();
    }
    let mut o = Map::new();
    o.insert("kg".into(), nv(kg));
    o.insert("levs".into(), Value::Array(levs));
    if r["sexo"] == "F" || r["sexo"] == "M" {
        o.insert("sexo".into(), r["sexo"].clone());
    }
    if equipo_ok(&r["equipamiento"]).is_some() {
        o.insert("equipamiento".into(), r["equipamiento"].clone());
    }
    let (dv, cl) = (lista(&r["divisiones"], 10, 40), lista(&r["clases"], 10, 12));
    if !dv.is_empty() {
        o.insert("divisiones".into(), Value::Array(dv));
    }
    if !cl.is_empty() {
        o.insert("clases".into(), Value::Array(cl));
    }
    Some(Value::Object(o))
}

/// Campos editables del meet. Solo devuelve los que vienen en el cuerpo.
pub fn limpiar_campos(b: &Value, parcial: bool) -> R<Map<String, Value>> {
    if !b.is_object() {
        return mal(400, "Cuerpo no válido");
    }
    let mut o = Map::new();
    let tiene = |k: &str| b.get(k).is_some();
    if tiene("nombre") {
        let t = txt(&b["nombre"], 120);
        if t.is_empty() {
            return mal(400, "El meet necesita un nombre");
        }
        o.insert("nombre".into(), json!(t));
    }
    for (k, msg) in [("fecha", "La fecha debe ser AAAA-MM-DD"), ("fechaFin", "La fecha final debe ser AAAA-MM-DD")] {
        if tiene(k) {
            let v = &b[k];
            if v.is_null() || *v == "" {
                o.insert(k.into(), json!(""));
            } else {
                let f = fecha(v);
                if f.is_empty() {
                    return mal(400, msg);
                }
                o.insert(k.into(), json!(f));
            }
        }
    }
    for (k, m) in [("sede", 120), ("ciudad", 80), ("pais", 80), ("organizador", 120), ("descripcion", 2000), ("federacion", 60)] {
        if tiene(k) {
            o.insert(k.into(), json!(txt(&b[k], m)));
        }
    }
    if tiene("stream") {
        o.insert("stream".into(), json!(url(&b["stream"])));
    }
    if tiene("modo") {
        o.insert("modo".into(), json!(if b["modo"] == "otra" { "otra" } else { "IPF" }));
    }
    if tiene("aprobacion") {
        o.insert("aprobacion".into(), json!(if ["abierta", "mesa", "codigo"].iter().any(|s| b["aprobacion"] == *s) { b["aprobacion"].as_str().unwrap_or("mesa") } else { "mesa" }));
    }
    if tiene("control") {
        o.insert("control".into(), json!(if b["control"] == "testeada" || b["control"] == "no_testeada" { b["control"].as_str().unwrap_or("") } else { "" }));
    }
    if tiene("unidades") {
        o.insert("unidades".into(), json!("kg"));
    }
    if tiene("formula") {
        o.insert("formula".into(), json!(if ["GL", "DOTS", "Wilks", "Wilks 2020", "IPF"].iter().any(|s| b["formula"] == *s) { b["formula"].as_str().unwrap_or("GL") } else { "GL" }));
    }
    if tiene("barra") {
        o.insert("barra".into(), nv(num(&b["barra"], 5.0, 50.0).unwrap_or(20.0)));
    }
    if tiene("barraSentadilla") {
        o.insert("barraSentadilla".into(), nv_opt(num(&b["barraSentadilla"], 5.0, 50.0)));
    }
    if tiene("collar") {
        o.insert("collar".into(), nv(num(&b["collar"], 0.0, 10.0).unwrap_or(2.5)));
    }
    if tiene("collares") {
        let v = &b["collares"];
        o.insert("collares".into(), Value::Bool(!(*v == Value::Bool(false) || v.as_f64() == Some(0.0) || *v == "false")));
    }
    if tiene("barrasReglas") {
        let l: Vec<Value> = b["barrasReglas"].as_array().map(|a| a.iter().take(10).filter(|r| r.is_object()).filter_map(limpiar_regla_barra).collect()).unwrap_or_default();
        o.insert("barrasReglas".into(), Value::Array(l));
    }
    if tiene("discos") {
        let l = match b["discos"].as_array() {
            Some(a) => a.iter().take(20).filter(|d| d.is_object()).map(|d| json!({
                "kg": nv(num(&d["kg"], 0.05, 50.0).unwrap_or(0.0)), "pares": nv(num(&d["pares"], 0.0, 50.0).unwrap_or(0.0)), "color": txt(&d["color"], 20),
            })).collect(),
            None => vec![],
        };
        o.insert("discos".into(), Value::Array(l));
    }
    if tiene("relojes") {
        let l = match b["relojes"].as_array() {
            Some(a) => a.iter().take(4).filter_map(|n| num(n, 1.0, 3600.0)).map(nv).collect(),
            None => vec![json!(60), json!(180)],
        };
        o.insert("relojes".into(), Value::Array(l));
    }
    if tiene("pararAlVotar") {
        o.insert("pararAlVotar".into(), Value::Bool(truthy(&b["pararAlVotar"])));
    }
    if tiene("libras") {
        o.insert("libras".into(), Value::Bool(truthy(&b["libras"])));
    }
    if tiene("runningTotal") {
        o.insert("runningTotal".into(), Value::Bool(truthy(&b["runningTotal"])));
    }
    if tiene("plataformas") {
        let l: Vec<Value> = b["plataformas"].as_array().map(|a| a.iter().take(12).map(|p| txt(p, 40)).filter(|p| !p.is_empty()).map(Value::from).collect()).unwrap_or_default();
        o.insert("plataformas".into(), if l.is_empty() { json!(["Tarima 1"]) } else { Value::Array(l) });
    }
    if tiene("sesiones") {
        let l: Vec<Value> = b["sesiones"].as_array().map(|a| a.iter().take(30).filter(|s| s.is_object()).map(|s| json!({
            "id": txt_s(&js_string_vacio(&s["id"]), 20), "nombre": txt(&s["nombre"], 60), "fecha": fecha(&s["fecha"]), "hora": txt(&s["hora"], 5), "plataforma": txt(&s["plataforma"], 40),
        })).filter(|s| s["id"] != "").collect()).unwrap_or_default();
        o.insert("sesiones".into(), Value::Array(l));
    }
    if tiene("masterEdad") {
        o.insert("masterEdad".into(), Value::Bool(truthy(&b["masterEdad"])));
    }
    if tiene("divisiones") {
        let mut v: Vec<Value> = vec![];
        for d in b["divisiones"].as_array().map(|a| a.iter().take(200).filter(|d| d.is_object()).collect::<Vec<_>>()).unwrap_or_default() {
            let codigo = txt(&d["codigo"], 24);
            if codigo.is_empty() || v.iter().any(|x| x["codigo"] == json!(codigo)) {
                continue;
            }
            let mut o2 = Map::new();
            o2.insert("codigo".into(), json!(codigo));
            o2.insert("nombre".into(), json!(txt(&d["nombre"], 80)));
            o2.insert("modalidad".into(), json!(equipo_ok(&d["modalidad"]).unwrap_or("")));
            o2.insert("eventos".into(), json!(match d["eventos"].as_str() { Some(e) if !e.is_empty() && ["S", "B", "D"].iter().fold(e, |r, l| r.strip_prefix(l).unwrap_or(r)).is_empty() => e, _ => "SBD" }));
            if d["sexo"] == "F" || d["sexo"] == "M" {
                o2.insert("sexo".into(), d["sexo"].clone());
            }
            for k in ["edadMin", "edadMax"] {
                if let Some(n) = num(&d[k], 0.0, 120.0) {
                    o2.insert(k.into(), nv(n.round()));
                }
            }
            if truthy(&d["oculta"]) {
                o2.insert("oculta".into(), Value::Bool(true));
            }
            v.push(Value::Object(o2));
        }
        o.insert("divisiones".into(), Value::Array(v));
    }
    if tiene("maxFlight") {
        o.insert("maxFlight".into(), nv(num(&b["maxFlight"], 1.0, 100.0).unwrap_or(14.0)));
    }
    if tiene("publico") {
        o.insert("publico".into(), Value::Bool(truthy(&b["publico"])));
    }
    if tiene("cerrado") {
        o.insert("cerrado".into(), Value::Bool(truthy(&b["cerrado"])));
    }
    if tiene("hud") {
        let v = &b["hud"];
        if !v.is_object() || largo16(&v.to_string()) > 8000 {
            return mal(400, "Ajustes de pantalla no válidos");
        }
        o.insert("hud".into(), v.clone());
    }
    // `b.privado?.codigoJuez ?? b.codigoJuez`
    let cj: Option<&Value> = if !b["privado"]["codigoJuez"].is_null() { Some(&b["privado"]["codigoJuez"]) } else { b.get("codigoJuez") };
    if let Some(cj) = cj {
        let c = txt_s(&js_string(cj), 40);
        if c.is_empty() {
            return mal(400, "El código de jueces no puede estar vacío");
        }
        o.insert("privado".into(), json!({"codigoJuez": c}));
    }
    if !parcial && !o.contains_key("nombre") {
        return mal(400, "El meet necesita un nombre");
    }
    Ok(o)
}

pub fn id_nuevo(nombre: &str) -> String {
    format!("{}-{}", slug(nombre), hex_aleatorio(3))
}
pub fn codigo_nuevo() -> String {
    format!("{:06}", entero_aleatorio(1_000_000))
}

pub fn meet_nuevo(body: &Value, existe: &dyn Fn(&str) -> bool) -> R<Value> {
    let c = limpiar_campos(body, false)?;
    let nombre = c.get("nombre").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let mut id = if id_seguro(&body["id"]) { body["id"].as_str().unwrap_or("").to_string() } else { id_nuevo(&nombre) };
    while existe(&id) {
        id = id_nuevo(&nombre);
    }
    let ahora = ahora_ms();
    let mut m = Map::new();
    let defs = json!({
        "id": id, "fecha": "", "fechaFin": "", "sede": "", "ciudad": "", "pais": "", "organizador": "", "descripcion": "", "stream": "", "federacion": "", "modo": "IPF",
        "aprobacion": "mesa", "unidades": "kg", "formula": "GL", "barra": 20, "collar": 2.5, "discos": [], "relojes": [60, 180], "pararAlVotar": true,
        "plataformas": ["Tarima 1"], "publico": true, "cerrado": false, "hud": {},
    });
    if let Value::Object(d) = defs {
        m.extend(d);
    }
    let cod = c.get("privado").and_then(|p| p["codigoJuez"].as_str()).map(str::to_string).filter(|s| !s.is_empty()).unwrap_or_else(codigo_nuevo);
    for (k, v) in c {
        m.insert(k, v);
    }
    m.insert("atletas".into(), json!([]));
    m.insert("vivo".into(), json!({}));
    m.insert("aplausos".into(), json!({}));
    m.insert("actividad".into(), json!([]));
    m.insert("privado".into(), json!({"codigoJuez": cod, "juecesConocidos": {}}));
    m.insert("creado".into(), json!(ahora));
    m.insert("actualizado".into(), json!(ahora));
    Ok(Value::Object(m))
}

/// Restaurar una copia: pasa todo por los mismos filtros.
pub fn meet_importado(raw: &Value) -> R<Value> {
    let r = if raw["meet"].is_object() { &raw["meet"] } else { raw };
    if !r.is_object() || !id_seguro(&r["id"]) {
        return mal(400, "La copia no es un meet de OpenMeets");
    }
    let mut cuerpo = r.clone();
    cuerpo["id"] = r["id"].clone();
    let mut m = meet_nuevo(&cuerpo, &|_| false)?;
    m["id"] = r["id"].clone();
    let mut atletas = vec![];
    if let Some(l) = r["atletas"].as_array() {
        for a in l.iter().take(MAX_ATLETAS) {
            atletas.push(limpiar_atleta(a, None)?);
        }
    }
    m["atletas"] = Value::Array(atletas);
    if let Some(v) = r["vivo"].as_object() {
        for (p, x) in v.iter().take(12) {
            if x.is_object() {
                m["vivo"][txt_s(p, 40)] = x.clone();
            }
        }
    }
    if let Some(v) = r["aplausos"].as_object() {
        for (k, n) in v {
            if es_id_seguro(k) {
                m["aplausos"][k.as_str()] = nv(num(n, 0.0, 1e9).unwrap_or(0.0));
            }
        }
    }
    if let Some(l) = r["actividad"].as_array() {
        let desde = l.len().saturating_sub(500);
        m["actividad"] = Value::Array(l[desde..].iter().filter(|x| x.is_object()).map(|x| json!({"ts": nv(num(&x["ts"], 0.0, 9e15).unwrap_or(0.0)), "texto": txt(&x["texto"], 300)})).collect());
    }
    if r["privado"]["juecesConocidos"].is_object() {
        m["privado"]["juecesConocidos"] = r["privado"]["juecesConocidos"].clone();
    }
    if let Some(docs) = r["privado"]["documentos"].as_object() {
        let ids: Vec<String> = m["atletas"].as_array().map(|l| l.iter().filter_map(|a| a["id"].as_str().map(String::from)).collect()).unwrap_or_default();
        for (aid, d) in docs {
            if !ids.contains(aid) {
                continue;
            }
            if let Ok(Some(x)) = limpiar_documento(d) {
                if !m["privado"]["documentos"].is_object() {
                    m["privado"]["documentos"] = json!({});
                }
                m["privado"]["documentos"][aid.as_str()] = x;
            }
        }
    }
    let creado = m["creado"].as_f64().unwrap_or(0.0);
    m["creado"] = nv(num(&r["creado"], 0.0, 9e15).unwrap_or(creado));
    Ok(m)
}

/* ---------- Documento de identidad (DATO SENSIBLE) ----------
   Vive solo en `meet.privado.documentos[aid]`, nunca en el atleta: `sin_privado` lo quita de toda vista pública. */
pub const TIPOS_DOC: [&str; 6] = ["CC", "TI", "CE", "PAS", "ID", "otro"];
/// { tipo, numero, pais? } normalizado (número sin espacios ni puntos y en mayúsculas), o None si no trae número. 400 si no vale.
pub fn limpiar_documento(d: &Value) -> R<Option<Value>> {
    if !d.is_object() {
        return Ok(None);
    }
    let crudo = if d["numero"].is_null() { String::new() } else { js_string(&d["numero"]) };
    let numero: String = crudo.to_uppercase().chars().filter(|c| !c.is_whitespace() && *c != '.').collect();
    if numero.is_empty() {
        return Ok(None);
    }
    if !(3..=30).contains(&numero.len()) || !numero.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '/' || c == '-') {
        return mal(400, "El documento solo admite letras, números y guiones (de 3 a 30 caracteres)");
    }
    let tipo = d["tipo"].as_str().filter(|t| TIPOS_DOC.contains(t)).unwrap_or("otro");
    let pais = d["pais"].as_str().map(str::trim).filter(|p| (2..=3).contains(&p.len()) && p.chars().all(|c| c.is_ascii_alphabetic())).map(str::to_uppercase);
    let mut o = json!({"tipo": tipo, "numero": numero});
    if let Some(p) = pais {
        o["pais"] = json!(p);
    }
    Ok(Some(o))
}
/// Clave de perfil de quien tiene documento: «doc-» + 24 hex de SHA-256(tipo|numero|pais).
pub fn clave_documento(d: &Value) -> String {
    use sha2::{Digest, Sha256};
    let t = format!("{}|{}|{}", d["tipo"].as_str().unwrap_or(""), d["numero"].as_str().unwrap_or(""), d["pais"].as_str().unwrap_or(""));
    let h: String = Sha256::digest(t.as_bytes()).iter().map(|b| format!("{b:02x}")).collect();
    format!("doc-{}", &h[..24])
}

pub fn sin_privado(m: &Value) -> Value {
    let mut c = m.clone();
    if let Some(o) = c.as_object_mut() {
        o.shift_remove("privado");
        o.shift_remove("dueno");
    }
    c
}

pub fn anotar(m: &mut Value, texto: &str) {
    if !truthy(&m["actividad"]) {
        m["actividad"] = json!([]);
    }
    if let Some(a) = m["actividad"].as_array_mut() {
        a.push(json!({"ts": ahora_ms(), "texto": txt_s(texto, 300)}));
        if a.len() > 500 {
            let sobra = a.len() - 500;
            a.drain(0..sobra);
        }
    }
}

const ESCENAS_REGIE: [&str; 9] = ["atleta", "siguientes", "clasif", "podio", "mejor", "record", "pausa", "patro", "oculto"];

fn logo_valido(l: &str) -> bool {
    let m = l.to_ascii_lowercase();
    if m.starts_with("http://") || m.starts_with("https://") {
        return l.len() > 8 && !l.chars().any(char::is_whitespace) && {
            let resto = &l[l.find("://").map(|i| i + 3).unwrap_or(0)..];
            !resto.is_empty() && !resto.starts_with(char::is_whitespace)
        };
    }
    for t in ["png", "jpeg", "webp", "svg+xml"] {
        let pre = format!("data:image/{t};base64,");
        if m.starts_with(&pre) {
            let cuerpo = &l[pre.len()..];
            return !cuerpo.is_empty() && cuerpo.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'='));
        }
    }
    false
}

/// Id de Spotify (22 caracteres base62) desde una URL de pista, «spotify:track:<id>» o el id suelto. "" si no vale.
pub fn spotify_id(x: &str) -> String {
    let s = x.trim();
    let mut r = s.strip_prefix("spotify:track:");
    if r.is_none() {
        if let Some(c) = s.strip_prefix("https://open.spotify.com/") {
            let c = match c.strip_prefix("intl-") { Some(i) => i.split_once('/').map(|x| x.1).unwrap_or(""), None => c };
            let c = c.strip_prefix("embed/").unwrap_or(c);
            r = c.strip_prefix("track/");
        } else {
            r = Some(s);
        }
    }
    let r = r.unwrap_or("");
    let id: String = r.chars().take(22).collect();
    let resto = &r[id.len()..];
    let ok = id.len() == 22 && id.chars().all(|c| c.is_ascii_alphanumeric()) && (resto.is_empty() || resto.starts_with(['?', '#', '/']));
    if ok { id } else { String::new() }
}

/// Ruta de la foto subida de ese atleta (`/api/meets/<meet>/foto/<aid>?v=<8 hex>`) o "".
pub fn foto_subida(x: &Value, aid: &str) -> String {
    let u = x.as_str().unwrap_or("");
    let Some(r) = u.strip_prefix("/api/meets/") else { return String::new() };
    let Some((meet, r)) = r.split_once("/foto/") else { return String::new() };
    let Some((a, v)) = r.split_once("?v=") else { return String::new() };
    let ok = u.len() <= 200 && crate::js::es_id_seguro(meet) && a == aid && v.len() == 8 && v.chars().all(|c| matches!(c, '0'..='9' | 'a'..='f'));
    if ok { u.to_string() } else { String::new() }
}

/// Dirección http(s) de ≤ 500 caracteres o "".
pub fn url_http(v: &Value) -> String {
    let u = txt(v, 100000);
    let m = u.to_ascii_lowercase();
    let resto = if m.starts_with("https://") { &u[8..] } else if m.starts_with("http://") { &u[7..] } else { "" };
    if largo16(&u) <= 500 && !resto.is_empty() && !u.chars().any(char::is_whitespace) { u } else { String::new() }
}

/// Lo que la transmisión añade a la regie (igual que `limpiarTransmision` de validar.js).
fn limpiar_transmision(d: &Value) -> Map<String, Value> {
    let mut fondos = Map::new();
    for e in ESCENAS_REGIE {
        let u = url_http(&d["fondos"][e]);
        if !u.is_empty() {
            fondos.insert(e.into(), json!(u));
        }
    }
    let elegir = |k: &str, validos: &[&str]| d[k].as_str().filter(|s| validos.contains(s)).unwrap_or("").to_string();
    let mut o = Map::new();
    o.insert("seg".into(), nv(num(&d["seg"], 3.0, 120.0).unwrap_or(15.0)));
    o.insert("fondos".into(), Value::Object(fondos));
    o.insert("trans".into(), json!(url_http(&d["trans"])));
    o.insert("croma".into(), json!(elegir("croma", &["verde", "magenta"])));
    o.insert("estilo".into(), json!(elegir("estilo", &["claro", "oscuro", "minimo"])));
    o.insert("cuenta".into(), json!({"fin": nv(num(&d["cuenta"]["fin"], 0.0, 9e15).unwrap_or(0.0)), "sonido": truthy(&d["cuenta"]["sonido"]), "texto": txt(&d["cuenta"]["texto"], 80)}));
    o.insert("repeticion".into(), json!(truthy(&d["repeticion"])));
    o
}

/// Estado de la regie del HUD: solo campos conocidos y logos como data URL pequeña o URL http(s).
pub fn limpiar_regie(d: &Value) -> Value {
    let logos: Vec<Value> = d["patro"]["logos"].as_array().map(|a| a.iter().filter(|l| l.as_str().is_some_and(|s| largo16(s) <= 40000 && logo_valido(s))).take(8).cloned().collect()).unwrap_or_default();
    let escena = d["escena"].as_str().filter(|s| ESCENAS_REGIE.contains(s)).unwrap_or("");
    let mut o = limpiar_transmision(d);
    o.insert("modo".into(), json!(if d["modo"] == "manual" { "manual" } else { "auto" }));
    o.insert("escena".into(), json!(escena));
    o.insert("cat".into(), json!(txt(&d["cat"], 120)));
    o.insert("texto".into(), json!(txt(&d["texto"], 200)));
    o.insert("dur".into(), nv(num(&d["dur"], 0.0, 600.0).unwrap_or(0.0)));
    o.insert("patro".into(), json!({"logos": logos, "seg": nv(num(&d["patro"]["seg"], 3.0, 60.0).unwrap_or(8.0))}));
    o.insert("v".into(), nv(num(&d["v"], 0.0, 9e15).unwrap_or(ahora_ms() as f64)));
    Value::Object(o)
}

/// Textos de actividad por cada intento que pasa a válido o nulo.
pub fn cambios_de_resultados(prev: &Value, nuevo: &Value) -> Vec<String> {
    let mut out = vec![];
    for l in LEVS {
        if let Some(lista) = nuevo["intentos"][l].as_array() {
            for (n, i) in lista.iter().enumerate() {
                let antes = &prev["intentos"][l][n];
                let r = &i["r"];
                let r_antes = if antes["r"].is_null() { &Value::Null } else { &antes["r"] };
                if !r.is_null() && r != r_antes {
                    let kg = if i["kg"].is_null() { "?".to_string() } else { js_string(&i["kg"]) };
                    out.push(format!("{}: {} {} · {} kg · {}", js_string(&nuevo["nombre"]), nombre_lev(l), n + 1, kg, if *r == 1 { "válido" } else { "nulo" }));
                }
                let kg = if i["kg"].is_null() { "?".to_string() } else { js_string(&i["kg"]) };
                if i["extra"] == true && antes["extra"] != true {
                    out.push(format!("{}: {} {} · {} kg · intento extra por error de carga", js_string(&nuevo["nombre"]), nombre_lev(l), n + 1, kg));
                }
                if i["jurado"].is_object() && i["jurado"]["ts"] != antes["jurado"]["ts"] {
                    out.push(format!("{}: {} {} · {} kg · jurado revoca la decisión: {}", js_string(&nuevo["nombre"]), nombre_lev(l), n + 1, kg, js_string_vacio(&i["jurado"]["motivo"])));
                }
            }
        }
    }
    out
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn atleta_y_meet() {
        let a = limpiar_atleta(&json!({"id": "a1", "nombre": "  Ana ", "sexo": "F", "peso": "62.4", "intentos": {"S": [{"kg": "100", "r": 1}]}}), None).unwrap();
        assert_eq!(a["nombre"], "Ana");
        assert_eq!(a["peso"], 62.4);
        assert_eq!(a["intentos"]["S"][0]["kg"], 100);
        assert_eq!(a["intentos"]["B"], json!([]));
        assert_eq!(a["division"], "Open");
        assert!(limpiar_atleta(&json!({"id": "MAL"}), None).is_err());
        let m = meet_nuevo(&json!({"nombre": "Copa Ñandú 2026", "fecha": "2030-01-01"}), &|_| false).unwrap();
        assert!(m["id"].as_str().unwrap().starts_with("copa-nandu-2026-"));
        assert_eq!(m["privado"]["codigoJuez"].as_str().unwrap().len(), 6);
        assert!(meet_nuevo(&json!({"fecha": "2030-01-01"}), &|_| false).is_err());
        assert!(meet_nuevo(&json!({"nombre": "x", "fecha": "mañana"}), &|_| false).is_err());
    }

    #[test]
    fn regie_y_cambios() {
        let r = limpiar_regie(&json!({"escena": "podio", "modo": "manual", "patro": {"logos": ["data:image/png;base64,AAAA", "javascript:1"], "seg": 999}}));
        assert_eq!(r["patro"]["logos"].as_array().unwrap().len(), 1);
        assert_eq!(r["patro"]["seg"], 8);
        let prev = json!({"intentos": {"S": [{"r": null}]}});
        let nuevo = json!({"nombre": "Ana", "intentos": {"S": [{"kg": 100, "r": 1}]}});
        assert_eq!(cambios_de_resultados(&prev, &nuevo), vec!["Ana: sentadilla 1 · 100 kg · válido"]);
        let x = limpiar_regie(&json!({"seg": 2, "fondos": {"atleta": " https://x.test/f.png ", "pausa": "ftp://x", "oculto": "https://x test"}, "trans": "http://x.test/t.mp4", "croma": "magenta", "estilo": "minimo", "cuenta": {"fin": 123, "sonido": true, "texto": "ok"}}));
        assert_eq!(x["seg"], 15);
        assert_eq!(x["fondos"], json!({"atleta": "https://x.test/f.png"}));
        assert_eq!((x["trans"].as_str(), x["croma"].as_str(), x["estilo"].as_str()), (Some("http://x.test/t.mp4"), Some("magenta"), Some("minimo")));
        assert_eq!(x["cuenta"], json!({"fin": 123, "sonido": true, "texto": "ok"}));
    }
}
