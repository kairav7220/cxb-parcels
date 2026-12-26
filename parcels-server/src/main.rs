use anyhow::Result;
use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::get,
};
use parcels_core::{Parcel, ParcelStore, Status};
use serde::Deserialize;
use std::path::{Component, PathBuf};
use std::sync::{Arc, Mutex};
use tokio::net::TcpListener;
use tower_http::services::{ServeDir, ServeFile};

type SharedStore = Arc<Mutex<ParcelStore>>;

#[derive(Deserialize)]
struct CreateParcelRequest {
    id: String,
    sender: String,
    destination: String,
    weight_kg: f64,
}

#[derive(Deserialize)]
struct UpdateStatusRequest {
    status: String,
}

#[tokio::main]
async fn main() -> Result<()> {
    let store = ParcelStore::load("parcels.json")?;
    let shared_state: SharedStore = Arc::new(Mutex::new(store));

    let ui_dir = ui_dir();
    let ui_index = ui_dir.join("index.html");
    if !ui_index.exists() {
        println!(
            "UI bundle not found at {}. Build it with `npm install && npm run build` in parcels-ui.",
            ui_index.display()
        );
    }

    let app = Router::new()
        .route("/health", get(health_check))
        .route("/parcels", get(list_parcels).post(create_parcel))
        .route("/parcels/{id}", get(get_parcel).patch(update_parcel_status))
        .with_state(shared_state)
        .fallback_service(ServeDir::new(&ui_dir).fallback(ServeFile::new(ui_index)));

    let host = std::env::var("HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port = std::env::var("PORT").unwrap_or_else(|_| "3000".to_string());
    let listener = TcpListener::bind(format!("{host}:{port}")).await?;
    println!("CXB Parcels server running at http://{host}:{port}");

    axum::serve(listener, app).await?;
    Ok(())
}

fn ui_dir() -> PathBuf {
    let raw = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../parcels-ui/dist");
    raw.components().fold(PathBuf::new(), |mut acc, component| {
        match component {
            Component::ParentDir => {
                acc.pop();
            }
            other => acc.push(other.as_os_str()),
        }
        acc
    })
}

async fn health_check() -> &'static str {
    "CXB Parcels API is online!"
}

async fn list_parcels(State(state): State<SharedStore>) -> Json<Vec<Parcel>> {
    let store = state.lock().unwrap();
    Json(store.parcels.clone())
}

async fn get_parcel(
    State(state): State<SharedStore>,
    Path(id): Path<String>,
) -> Result<Json<Parcel>, StatusCode> {
    let store = state.lock().unwrap();
    match store.find(&id) {
        Some(parcel) => Ok(Json(parcel.clone())),
        None => Err(StatusCode::NOT_FOUND),
    }
}

async fn create_parcel(
    State(state): State<SharedStore>,
    Json(payload): Json<CreateParcelRequest>,
) -> Result<(StatusCode, Json<Parcel>), StatusCode> {
    let parcel = Parcel::new(
        payload.id,
        payload.sender,
        payload.destination,
        payload.weight_kg,
    )
    .map_err(|_| StatusCode::BAD_REQUEST)?;

    let mut store = state.lock().unwrap();
    store
        .add(parcel.clone())
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok((StatusCode::CREATED, Json(parcel)))
}

async fn update_parcel_status(
    State(state): State<SharedStore>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateStatusRequest>,
) -> Result<StatusCode, StatusCode> {
    let new_status = match payload.status.to_lowercase().as_str() {
        "received" => Status::Received,
        "transit" | "intransit" => Status::InTransit,
        "delivered" => Status::Delivered,
        _ => return Err(StatusCode::BAD_REQUEST),
    };

    let mut store = state.lock().unwrap();
    store
        .update_status(&id, new_status)
        .map_err(|_| StatusCode::NOT_FOUND)?;

    Ok(StatusCode::OK)
}
