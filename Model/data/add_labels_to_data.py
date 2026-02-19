"""
This file is intended to ask for labels in the following format:
Start time, End time, label
once this information is obtained it will add for all the rows within the start and end time the corresponding label to a new column named "label"
labels are "0" "1" "2" "3" 
labels mapping:
0 : awake
1 : light sleep
2 : deep sleep
3 : REM sleep
"""

import tkinter as tk
from tkinter import filedialog, messagebox, ttk
import pandas as pd
from datetime import datetime
import os
import re


class SleepLabelingApp:
    def __init__(self, root):
        self.root = root
        self.root.title("Sleep Data Labeling Tool")
        self.root.geometry("800x700")
        self.root.configure(bg="#f0f0f0")
        
        self.csv_file_path = None
        self.df = None
        self.labels_list = []
        self.time_column = None
        
        # Label mapping
        self.label_mapping = {
            "0": "Awake",
            "1": "Light Sleep",
            "2": "Deep Sleep",
            "3": "REM Sleep"
        }
        
        self.setup_ui()
    
    def setup_ui(self):
        # File selection frame
        file_frame = tk.Frame(self.root, padx=15, pady=15, bg="#f0f0f0")
        file_frame.pack(fill=tk.X)
        
        tk.Label(file_frame, text="CSV File:", font=("Arial", 11, "bold"), bg="#f0f0f0").pack(anchor=tk.W)
        
        file_select_frame = tk.Frame(file_frame, bg="#f0f0f0")
        file_select_frame.pack(fill=tk.X, pady=5)
        
        self.file_label = tk.Label(file_select_frame, text="No file selected", fg="gray", bg="#ffffff", relief=tk.SUNKEN, padx=10, pady=5)
        self.file_label.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(0, 10))
        
        tk.Button(file_select_frame, text="Browse", command=self.select_file, bg="#607D8B", fg="white", padx=20, pady=5, relief=tk.RAISED).pack(side=tk.RIGHT)
        
        # Separator
        ttk.Separator(self.root, orient="horizontal").pack(fill=tk.X, pady=15)
        
        # Label entry frame
        entry_frame = tk.Frame(self.root, padx=15, pady=10, bg="#f0f0f0")
        entry_frame.pack(fill=tk.BOTH)
        
        tk.Label(entry_frame, text="Add Labels", font=("Arial", 13, "bold"), bg="#f0f0f0", fg="#333").pack(anchor=tk.W, pady=(0, 5))
        
        # Start time
        tk.Label(entry_frame, text="Start Time:", font=("Arial", 10), bg="#f0f0f0").pack(anchor=tk.W, pady=(10, 0))
        self.start_time_entry = tk.Entry(entry_frame, width=35, font=("Arial", 10), relief=tk.SOLID, bd=1)
        self.start_time_entry.pack(anchor=tk.W, pady=2)
        tk.Label(entry_frame, text="(Format: YYYY-MM-DD HH:MM:SS or as in CSV)", fg="#666", font=("Arial", 8), bg="#f0f0f0").pack(anchor=tk.W)
        
        # End time
        tk.Label(entry_frame, text="End Time:", font=("Arial", 10), bg="#f0f0f0").pack(anchor=tk.W, pady=(10, 0))
        self.end_time_entry = tk.Entry(entry_frame, width=35, font=("Arial", 10), relief=tk.SOLID, bd=1)
        self.end_time_entry.pack(anchor=tk.W, pady=2)
        tk.Label(entry_frame, text="(Format: YYYY-MM-DD HH:MM:SS or as in CSV)", fg="#666", font=("Arial", 8), bg="#f0f0f0").pack(anchor=tk.W)
        
        # Label selection
        tk.Label(entry_frame, text="Label:", font=("Arial", 10), bg="#f0f0f0").pack(anchor=tk.W, pady=(10, 0))
        self.label_var = tk.StringVar(value="0")
        label_frame = tk.Frame(entry_frame, bg="#f0f0f0")
        label_frame.pack(anchor=tk.W, pady=5)
        
        for value, name in self.label_mapping.items():
            tk.Radiobutton(label_frame, text=f"{value} - {name}", variable=self.label_var, 
                          value=value, font=("Arial", 9), bg="#f0f0f0").pack(anchor=tk.W, pady=2)
        
        # Add button
        tk.Button(entry_frame, text="Add Label", command=self.add_label, 
                 bg="#4CAF50", fg="white", font=("Arial", 11, "bold"), padx=30, pady=8, relief=tk.RAISED, cursor="hand2").pack(pady=15)
        
        # Separator
        ttk.Separator(self.root, orient="horizontal").pack(fill=tk.X, pady=15)
        
        # Labels list frame
        list_frame = tk.Frame(self.root, padx=15, pady=10, bg="#f0f0f0")
        list_frame.pack(fill=tk.BOTH, expand=True)
        
        header_frame = tk.Frame(list_frame, bg="#f0f0f0")
        header_frame.pack(fill=tk.X, pady=(0, 5))
        
        tk.Label(header_frame, text="Added Labels:", font=("Arial", 11, "bold"), bg="#f0f0f0", fg="#333").pack(side=tk.LEFT)
        tk.Label(header_frame, text="(Select a label to delete)", font=("Arial", 8), fg="#666", bg="#f0f0f0").pack(side=tk.LEFT, padx=10)
        
        # Listbox with scrollbar
        list_scroll_frame = tk.Frame(list_frame, bg="#f0f0f0")
        list_scroll_frame.pack(fill=tk.BOTH, expand=True, pady=5)
        
        scrollbar = tk.Scrollbar(list_scroll_frame)
        scrollbar.pack(side=tk.RIGHT, fill=tk.Y)
        
        self.labels_listbox = tk.Listbox(list_scroll_frame, yscrollcommand=scrollbar.set, height=8, 
                                         font=("Arial", 10), selectmode=tk.SINGLE, 
                                         bg="#ffffff", selectbackground="#2196F3", selectforeground="white")
        self.labels_listbox.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        scrollbar.config(command=self.labels_listbox.yview)
        
        # Delete button for selected label
        delete_button_frame = tk.Frame(list_frame, bg="#f0f0f0")
        delete_button_frame.pack(fill=tk.X, pady=5)
        
        tk.Button(delete_button_frame, text="Delete Selected Label", command=self.delete_selected_label,
                 bg="#FF9800", fg="white", font=("Arial", 10, "bold"), padx=15, pady=5, cursor="hand2").pack(side=tk.LEFT)
        
        # Bottom buttons
        button_frame = tk.Frame(self.root, padx=15, pady=15, bg="#f0f0f0")
        button_frame.pack(fill=tk.X)
        
        tk.Button(button_frame, text="Clear All Labels", command=self.clear_labels,
                 bg="#f44336", fg="white", font=("Arial", 10), padx=15, pady=8, cursor="hand2").pack(side=tk.LEFT, padx=5)
        tk.Button(button_frame, text="Save Labeled File", command=self.save_labeled_file,
                 bg="#2196F3", fg="white", font=("Arial", 11, "bold"), padx=30, pady=8, relief=tk.RAISED, cursor="hand2").pack(side=tk.RIGHT, padx=5)
    
    def select_file(self):
        file_path = filedialog.askopenfilename(
            title="Select CSV File",
            filetypes=[("CSV files", "*.csv"), ("All files", "*.*")]
        )
        
        if file_path:
            try:
                self.df = pd.read_csv(file_path)
                self.csv_file_path = file_path
                self.file_label.config(text=os.path.basename(file_path), fg="black")
                
                # Try to identify time column
                self.identify_time_column()
                
                messagebox.showinfo("Success", f"File loaded successfully!\nRows: {len(self.df)}\nColumns: {list(self.df.columns)}")
            except Exception as e:
                messagebox.showerror("Error", f"Failed to load CSV file:\n{str(e)}")
    
    def identify_time_column(self):
        """Try to identify which column contains time/timestamp data"""
        time_keywords = ['time', 'timestamp', 'datetime', 'date']
        for col in self.df.columns:
            if any(keyword in col.lower() for keyword in time_keywords):
                self.time_column = col
                return
        
        # If no column name matches, use the first column
        if len(self.df.columns) > 0:
            self.time_column = self.df.columns[0]
    
    def parse_custom_time(self, time_str, reference_year=None):
        """Parse time string in format DD/MM - HH:mm to datetime object"""
        if reference_year is None:
            reference_year = datetime.now().year
        
        try:
            # Format: "DD/MM - HH:mm" or "DD/MM - H:mm"
            # Clean up the string
            time_str = time_str.strip()
            
            # Extract components using regex
            match = re.match(r'(\d{1,2})/(\d{1,2})\s*-\s*(\d{1,2}):(\d{2})', time_str)
            if match:
                day, month, hour, minute = match.groups()
                dt = datetime(reference_year, int(month), int(day), int(hour), int(minute))
                return dt
            else:
                return None
        except Exception as e:
            return None
    
    def extract_date_prefix(self, time_str):
        """Extract the DD/MM - part from a time string"""
        try:
            match = re.match(r'(\d{1,2}/\d{1,2}\s*-\s*)', time_str)
            if match:
                return match.group(1)
            return ""
        except:
            return ""
    
    def increment_time(self, time_str):
        """Increment the time by 1 unit (minute or second depending on format)"""
        try:
            # Check if there's a colon in the time string
            if ':' in time_str:
                # Split by the last colon to get the last number
                parts = time_str.rsplit(':', 1)
                if len(parts) == 2:
                    prefix = parts[0]
                    last_num_str = parts[1].strip()
                    
                    # Extract just the number (in case there are extra characters)
                    num_match = ''
                    for char in last_num_str:
                        if char.isdigit():
                            num_match += char
                        else:
                            break
                    
                    if num_match:
                        last_num = int(num_match)
                        incremented = last_num + 1
                        # Replace the number in the original string
                        new_time = f"{prefix}:{last_num_str.replace(num_match, str(incremented), 1)}"
                        return new_time
            
            return time_str
        except:
            return time_str
    
    def add_label(self):
        if self.df is None:
            messagebox.showwarning("Warning", "Please select a CSV file first!")
            return
        
        start_time = self.start_time_entry.get().strip()
        end_time = self.end_time_entry.get().strip()
        label = self.label_var.get()
        
        if not start_time or not end_time:
            messagebox.showwarning("Warning", "Please enter both start and end times!")
            return
        
        # Add to list
        label_info = {
            "start": start_time,
            "end": end_time,
            "label": label
        }
        self.labels_list.append(label_info)
        
        # Update listbox
        display_text = f"{start_time} → {end_time} : {label} ({self.label_mapping[label]})"
        self.labels_listbox.insert(tk.END, display_text)
        
        # Auto-fill start time for next label
        next_start_time = self.increment_time(end_time)
        
        # Extract date prefix for end time auto-fill
        date_prefix = self.extract_date_prefix(end_time)
        
        # Clear entries
        self.start_time_entry.delete(0, tk.END)
        self.end_time_entry.delete(0, tk.END)
        
        # Set the incremented time as the new start time
        self.start_time_entry.insert(0, next_start_time)
        
        # Set the date prefix in end time field
        if date_prefix:
            self.end_time_entry.insert(0, date_prefix)
        
        # Focus on end time entry for better UX
        self.end_time_entry.focus_set()
    
    def delete_selected_label(self):
        """Delete the currently selected label from the list"""
        selected_indices = self.labels_listbox.curselection()
        
        if not selected_indices:
            messagebox.showwarning("Warning", "Please select a label to delete!")
            return
        
        selected_index = selected_indices[0]
        
        if messagebox.askyesno("Confirm", "Are you sure you want to delete this label?"):
            # Remove from labels list
            del self.labels_list[selected_index]
            
            # Remove from listbox
            self.labels_listbox.delete(selected_index)
            
            messagebox.showinfo("Success", "Label deleted successfully!")
    
    def clear_labels(self):
        if messagebox.askyesno("Confirm", "Are you sure you want to clear all labels?"):
            self.labels_list.clear()
            self.labels_listbox.delete(0, tk.END)
    
    def save_labeled_file(self):
        if self.df is None:
            messagebox.showwarning("Warning", "Please select a CSV file first!")
            return
        
        if not self.labels_list:
            messagebox.showwarning("Warning", "Please add at least one label!")
            return
        
        try:
            # Initialize label column with NaN
            self.df['label'] = None
            
            # Convert time column to datetime if needed
            time_col = self.time_column
            
            # Parse CSV timestamps with custom format
            df_times = []
            for time_val in self.df[time_col]:
                parsed_time = self.parse_custom_time(str(time_val))
                df_times.append(parsed_time)
            
            # Convert to Series for easier comparison
            df_times = pd.Series(df_times)
            
            # Apply each label
            for label_info in self.labels_list:
                # Parse user input times
                start = self.parse_custom_time(label_info['start'])
                end = self.parse_custom_time(label_info['end'])
                
                if start is None or end is None:
                    print(f"Warning: Could not parse times for label {label_info}")
                    continue
                
                # Create mask for rows within the time range
                mask = (df_times >= start) & (df_times <= end)
                
                self.df.loc[mask, 'label'] = label_info['label']
            
            # Save to new file
            output_dir = "/Users/tobias/Documents/NEUROWAKE/MODELO/data"
            os.makedirs(output_dir, exist_ok=True)
            
            original_filename = os.path.basename(self.csv_file_path)
            filename_without_ext = os.path.splitext(original_filename)[0]
            new_filename = f"{filename_without_ext}_labeled.csv"
            output_path = os.path.join(output_dir, new_filename)
            
            self.df.to_csv(output_path, index=False)
            
            labeled_count = self.df['label'].notna().sum()
            total_count = len(self.df)
            
            messagebox.showinfo("Success", 
                f"File saved successfully!\n\nOutput: {new_filename}\nLocation: {output_dir}\n\nLabeled rows: {labeled_count}/{total_count}")
            
        except Exception as e:
            messagebox.showerror("Error", f"Failed to save labeled file:\n{str(e)}")


def main():
    root = tk.Tk()
    app = SleepLabelingApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()

