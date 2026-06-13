import openpyxl
import csv
import os

def export_capability_library():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    excel_path = os.path.join(script_dir, "Problem#1_Sample_Datasets (TEKROWE).xlsx")
    csv_path = os.path.join(script_dir, "capability_library.csv")

    if not os.path.exists(excel_path):
        print(f"Error: {excel_path} not found.")
        return

    print(f"Loading {excel_path}...")
    wb = openpyxl.load_workbook(excel_path, data_only=True)
    
    # Locate the capability library sheet
    sheet_name = None
    for name in wb.sheetnames:
        if "Capability Library" in name:
            sheet_name = name
            break
            
    if not sheet_name:
        print("Error: Capability Library sheet not found in the workbook.")
        return
        
    sheet = wb[sheet_name]
    print(f"Reading sheet: {sheet_name}...")
    
    # Rows 1 and 2 are title/header rows. Row 3 contains the actual column names.
    rows = list(sheet.iter_rows(values_only=True))
    headers = rows[2]  # Row 3 (0-indexed 2)
    data_rows = rows[3:]  # Row 4 onwards
    
    # Write to CSV
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(headers)
        for row in data_rows:
            # Check if row is not completely empty
            if any(cell is not None for cell in row):
                writer.writerow(row)
                
    print(f"Success: Exported {len(data_rows)} rows to {csv_path}")

if __name__ == "__main__":
    export_capability_library()
