//! The tables the interface shows must say what the web game's rules say.

use civ_content::{
    age::Age,
    band::Band,
    building::{BuildingKind, Surface},
    job::Job,
};
use serde_json::Value;

fn data(name: &str) -> Value {
    let path = format!("{}/../../docs/rewrite/data/{name}", env!("CARGO_MANIFEST_DIR"));
    let text = std::fs::read_to_string(path).expect("the exported data is in the repository");

    serde_json::from_str(&text).expect("the exported data is JSON")
}

fn list(value: &Value) -> &Vec<Value> {
    value.as_array().expect("a list")
}

/// The web game numbers its ages from 1.
fn age_number(age: Age) -> u64 {
    let place = Age::ALL.iter().position(|&other| other == age);

    place.expect("every age is listed") as u64 + 1
}

#[test]
fn buildings() {
    let rules = data("rules.json");
    let structures = data("structures.json");
    let table = rules["resources"]["BUILDING_RULES"].as_object().expect("a table");

    assert_eq!(table.len(), BuildingKind::ALL.len());

    for kind in BuildingKind::ALL {
        let def = kind.def();
        let entry = &table[def.key];
        let structure = list(&structures)
            .iter()
            .find(|structure| structure["id"] == def.key)
            .expect("every building has a structure");

        assert_eq!(structure["name"], def.name);
        assert_eq!(entry["era"], age_number(def.age), "{}", def.key);
        assert_eq!(entry["category"], format!("{:?}", def.category).to_lowercase());
        assert_eq!(entry["cost"]["wood"], def.cost.wood, "{}", def.key);
        assert_eq!(entry["cost"]["stone"], def.cost.stone, "{}", def.key);
        assert_eq!(entry["flux"].as_u64().unwrap_or(0), u64::from(def.cost.flux));
        assert_eq!(entry["use"], def.use_text, "{}", def.key);
        assert_eq!(structure["footprint"][0], def.footprint.0, "{}", def.key);
        assert_eq!(structure["footprint"][1], def.footprint.1, "{}", def.key);
    }
}

#[test]
fn surfaces() {
    let rules = data("rules.json");
    let table: Vec<&Value> = ["ROADS", "FLOORS"]
        .iter()
        .flat_map(|name| list(&rules["resources"][name]))
        .collect();

    assert_eq!(table.len(), Surface::ALL.len());

    for (surface, entry) in Surface::ALL.into_iter().zip(table) {
        let def = surface.def();

        assert_eq!(entry["id"], def.key);
        assert_eq!(entry["name"], def.name);
        assert_eq!(entry["era"], age_number(def.age));
        assert_eq!(entry["cost"]["wood"], def.cost.wood);
        assert_eq!(entry["cost"]["stone"], def.cost.stone);
        assert_eq!(entry["use"], def.use_text);
        assert_eq!(entry["kind"] == "road", surface.is_road());
        assert_eq!(entry["tier"], surface.grade());
        assert!((entry["work"].as_f64().expect("a number") - surface.work()).abs() < 1e-9);
    }
}

#[test]
fn ages_jobs_and_chaos_bands() {
    let rules = data("rules.json");

    assert_eq!(list(&rules["eras"]["ERAS"]).len(), Age::ALL.len());

    for (age, entry) in Age::ALL.into_iter().zip(list(&rules["eras"]["ERAS"])) {
        let def = age.def();

        assert_eq!(entry["numeral"], def.numeral);
        assert_eq!(entry["name"], def.name);
        assert_eq!(entry["summary"], def.summary);
    }

    let jobs = &rules["jobs"];

    assert_eq!(list(&jobs["JOBS"]).len(), Job::ALL.len());

    for (job, key) in Job::ALL.into_iter().zip(list(&jobs["JOBS"])) {
        let def = job.def();

        assert_eq!(*key, def.key);
        assert_eq!(jobs["JOB_NAMES"][def.key], def.name);
        assert_eq!(jobs["JOB_HINTS"][def.key], def.hint);
        assert_eq!(
            jobs["JOB_ERA"][def.key].as_u64().unwrap_or(1),
            age_number(def.age)
        );
    }

    for (band, entry) in Band::ALL.into_iter().zip(list(&rules["chaos"]["BANDS"])) {
        let def = band.def();

        assert_eq!(entry["name"], def.name);
        assert_eq!(entry["from"].as_f64(), Some(f64::from(def.from)));
        assert_eq!(entry["summary"], def.summary);
        assert_eq!(Band::at(def.from), band);
    }
}

#[test]
fn where_buildings_stand_and_who_sleeps_in_them() {
    let rules = data("rules.json");
    let structures = data("structures.json");

    for kind in BuildingKind::ALL {
        let key = kind.def().key;
        let entry = &rules["resources"]["BUILDING_RULES"][key];
        let structure = list(&structures)
            .iter()
            .find(|structure| structure["id"] == key)
            .expect("every building has a structure");
        let placement = structure["placement"].as_str().unwrap_or("ground");
        let turned = kind.footprint(true);
        let expected = structure["sideFootprint"].as_array().map_or_else(
            || (kind.def().footprint.1, kind.def().footprint.0),
            |side| (number(&side[0]), number(&side[1])),
        );

        assert_eq!(
            format!("{:?}", kind.placement()).to_lowercase(),
            placement,
            "{key}"
        );
        assert_eq!(structure["door"].as_i64(), kind.door().map(i64::from), "{key}");
        assert_eq!(turned, expected, "{key}");
        assert_eq!(
            entry["beds"].as_u64().unwrap_or(0),
            u64::from(kind.beds()),
            "{key}"
        );
        assert_eq!(entry["most"].as_u64(), kind.limit().map(u64::from), "{key}");
        assert_eq!(entry["stages"].as_u64().is_some(), kind.is_great_work(), "{key}");
    }
}

fn number(value: &Value) -> u8 {
    u8::try_from(value.as_u64().expect("a number")).expect("a small one")
}
