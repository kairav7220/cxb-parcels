use anyhow::Result;
use clap::{Parser, Subcommand};
use parcels_core::{Parcel, ParcelStore, Status};

#[derive(Parser)]
#[command(name = "cxb-cli", about = "CXB Parcels Front-Desk Management CLI")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    Add {
        #[arg(short, long)]
        id: String,
        #[arg(short, long)]
        sender: String,
        #[arg(short, long)]
        destination: String,
        #[arg(short, long)]
        weight: f64,
    },
    List,
    Track {
        #[arg(short, long)]
        id: String,
    },
    Update {
        #[arg(short, long)]
        id: String,
        #[arg(short, long)]
        status: String,
    },
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    let mut store = ParcelStore::load("parcels.json")?;

    match cli.command {
        Commands::Add {
            id,
            sender,
            destination,
            weight,
        } => {
            let parcel = Parcel::new(id.clone(), sender, destination, weight)?;
            let price = parcel.price_inr;
            store.add(parcel)?;
            println!("Parcel '{}' added! Shipping cost: ₹{:.2}", id, price);
        }

        Commands::List => {
            if store.parcels.is_empty() {
                println!("No parcels registered yet.");
            } else {
                println!("📦 CXB Parcels Inventory ({} total):", store.parcels.len());
                for p in &store.parcels {
                    println!(
                        "  [{}] {} -> {} | {:.1} kg | ₹{:.2} | Status: {:?}",
                        p.id, p.sender, p.destination, p.weight_kg, p.price_inr, p.status
                    );
                }
            }
        }

        Commands::Track { id } => match store.find(&id) {
            Some(p) => println!(
                "🔍 Found [{}]: Sender: {}, Destination: {}, Weight: {:.1} kg, Price: ₹{:.2}, Status: {:?}",
                p.id, p.sender, p.destination, p.weight_kg, p.price_inr, p.status
            ),
            None => println!("Parcel '{}' not found.", id),
        },
        Commands::Update { id, status } => {
            let parsed_status = match status.to_lowercase().as_str() {
                "received" => Status::Received,
                "transit" | "intransit" => Status::InTransit,
                "delivered" => Status::Delivered,
                _ => {
                    println!("Invalid status. Use: received, transit, or delivered");
                    return Ok(());
                }
            };
            store.update_status(&id, parsed_status)?;
            println!("🚚 Parcel '{}' status updated to '{}'!", id, status);
        }
    }

    Ok(())
}
