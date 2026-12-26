use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum ParcelError {
    #[error("Parcel with ID '{0}' was not found")]
    NotFound(String),
    #[error("Invalid parcel weight: {0} kg (must be greater than 0)")]
    InvalidWeight(f64),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum Status {
    Received,
    InTransit,
    Delivered,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Parcel {
    pub id: String,
    pub sender: String,
    pub destination: String,
    pub weight_kg: f64,
    pub price_inr: f64,
    pub status: Status,
}

impl Parcel {
    pub fn new(
        id: String,
        sender: String,
        destination: String,
        weight_kg: f64,
    ) -> Result<Self, ParcelError> {
        if weight_kg <= 0.0 {
            return Err(ParcelError::InvalidWeight(weight_kg));
        }

        let price_inr = 50.0 + (weight_kg * 35.0);
        Ok(Self {
            id,
            sender,
            destination,
            weight_kg,
            price_inr,
            status: Status::Received,
        })
    }
}

pub struct ParcelStore {
    file_path: String,
    pub parcels: Vec<Parcel>,
}

impl ParcelStore {
    pub fn load(file_path: &str) -> Result<Self> {
        let parcels = if Path::new(file_path).exists() {
            let data = fs::read_to_string(file_path)?;
            serde_json::from_str(&data).unwrap_or_default()
        } else {
            Vec::new()
        };

        Ok(Self {
            file_path: file_path.to_string(),
            parcels,
        })
    }

    pub fn save(&self) -> Result<()> {
        let json = serde_json::to_string_pretty(&self.parcels)?;
        fs::write(&self.file_path, json)?;
        Ok(())
    }

    pub fn add(&mut self, parcel: Parcel) -> Result<()> {
        self.parcels.push(parcel);
        self.save()
    }

    pub fn find(&self, id: &str) -> Option<&Parcel> {
        self.parcels.iter().find(|p| p.id.eq_ignore_ascii_case(id))
    }

    pub fn update_status(&mut self, id: &str, new_status: Status) -> Result<()> {
        let parcel = self
            .parcels
            .iter_mut()
            .find(|p| p.id.eq_ignore_ascii_case(id))
            .ok_or_else(|| ParcelError::NotFound(id.to_string()))?;

        parcel.status = new_status;
        self.save()
    }
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parcel_pricing_calculation() {
        let parcel = Parcel::new(
            "TEST-01".to_string(),
            "Aarav".to_string(),
            "Shimla".to_string(),
            2.0,
        )
        .unwrap();

        assert_eq!(parcel.price_inr, 120.0);
        assert_eq!(parcel.status, Status::Received);
    }

    #[test]
    fn test_invalid_weight_returns_error() {
        let result = Parcel::new(
            "TEST-02".to_string(),
            "Rohan".to_string(),
            "Delhi".to_string(),
            -1.5,
        );

        assert!(result.is_err());
    }

    #[test]
    fn test_store_add_find_and_update() {
        let test_file = "test_parcels_temp.json";
        let _ = fs::remove_file(test_file);

        let mut store = ParcelStore::load(test_file).unwrap();
        let parcel = Parcel::new(
            "TEST-03".to_string(),
            "Neha".to_string(),
            "Hamirpur".to_string(),
            1.0,
        )
        .unwrap();

        store.add(parcel).unwrap();
        assert!(store.find("test-03").is_some());

        store.update_status("TEST-03", Status::Delivered).unwrap();
        assert_eq!(store.find("TEST-03").unwrap().status, Status::Delivered);

        let _ = fs::remove_file(test_file);
    }
}
