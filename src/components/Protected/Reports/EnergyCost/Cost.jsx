import React, { Fragment, useEffect, useState } from "react";
import { connect } from "react-redux";
import moment from "moment";

import DatePicker from "../../../common/DatePicker";

import {
  Button,
  DialogContent,
  DialogTitle,
  Dialog,
  Grid,
} from "@mui/material";
import { formatToCurrency } from "../../../../utils/formatToCurrency";

const Cost = ({
  open,
  setOpen,
  survey,
  typeoptions,
  saveData,
  deleteEnergyCost,
  isViewMode,
}) => {
  const [formData, setFormData] = useState({});
  const [isView, setIsView] = useState(false);
  useEffect(() => {
    setIsView(isViewMode);
  }, [isViewMode]);

  const handleInputChange = (e, idx) => {
    const { name, value } = e.target;
    const udata = {
      ...formData,
      [name]: value,
    };
    setFormData(udata);
  };

  const save = async (event) => {
    event.preventDefault();
    const form = event.target;
    if (!form.checkValidity()) {
      form.reportValidity();
    }
    const data = { ...formData };

    data.fromDate = new Date(data.fromDate);
    data.toDate = new Date(data.toDate);
    data.energyId = survey.energyId;
    data.budgetCategory = survey?.budgetCategory;
    saveData(data);
    setOpen(false);
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>View Energy Cost</DialogTitle>
        <DialogContent dividers>
          <Fragment>
            <Grid container spacing={1} sx={{
              rowGap: 2
            }}>
              <Grid size={{ sm: 8 }}>
                <label htmlFor="reference">Meter Reference</label>
                <input
                  style={{ maxWidth: "600px" }}
                  type="reference"
                  className="form-control"
                  id="reference"
                  disabled
                  value={survey?.reference}
                />
              </Grid>
              <Grid size={{ sm: 4 }}>
                <label htmlFor="budgetCategory">Budget Category</label>
                <select
                  name="budgetCategory"
                  className="form-control form-select"
                  id="budgetCategory"
                  value={survey?.budgetCategory}
                  onChange={handleInputChange}
                  required
                  disabled
                >
                  <option value="">Budget Category</option>
                  {typeoptions?.map((t) => (
                    <option value={t}>{t}</option>
                  ))}
                </select>
              </Grid>
              <Grid size={{ sm: 4 }}>
                {/* <label htmlFor="fromDate">From Date</label> */}
                <div>
                  <DatePicker
                    label="From Date"
                    value={formData?.fromDate}
                    enabled={!isView}
                    onChange={(date) => {
                      setFormData({
                        ...formData,
                        //dueDate: new Date(date),
                        fromDate: date && !isNaN(date) ? new Date(
                          date.getTime() - date.getTimezoneOffset() * 60000
                        ).toISOString() : null,
                      });
                    }}
                  />
                </div>
              </Grid>
              <Grid size={{ sm: 4 }}>
                <div style={{}}>
                  <DatePicker
                    label="To Date"
                    value={formData?.toDate}
                    disabled={isView}
                    onChange={(date) => {
                      setFormData({
                        ...formData,
                        //dueDate: new Date(date),
                        toDate: date && !isNaN(date) ? new Date(
                          date.getTime() - date.getTimezoneOffset() * 60000
                        ).toISOString() : null,
                      });
                    }}
                  />
                </div>
              </Grid>
              <Grid size={{ sm: 4 }}>
                <label htmlFor="cost">Cost (GBP)</label>
                <input
                  style={{ maxWidth: "300px" }}
                  type="number"
                  className="form-control"
                  disabled={isView}
                  name="cost"
                  onChange={handleInputChange}
                  required
                />
              </Grid>
              <Grid size={{ sm: 8 }}></Grid>

              <Grid size={{ sm: 12 }}>
                <div className="table-responsive" style={{ marginTop: "30px" }}>
                  <table className="table table-bordered f-11">
                    <thead className="table-dark">
                      <tr>
                        <th>Budget Category </th>
                        <th>From Date</th>
                        <th>To Date</th>
                        <th>Cost (GBP)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {survey?.costList?.length === 0 && (
                        <tr>
                          <td colSpan={5} align="center">
                            No record
                          </td>
                        </tr>
                      )}
                      {survey?.costList
                        ?.sort(
                          (a, b) => new Date(b.fromDate) - new Date(a.fromDate)
                        )
                        ?.map((d, idx) => (
                          <tr>
                            <td>{d.budgetCategory}</td>
                            <td>
                              {d?.fromDate
                                ? moment(d?.fromDate).format("DD/MM/YYYY")
                                : "-"}
                            </td>
                            <td>
                              {d?.toDate
                                ? moment(d?.toDate).format("DD/MM/YYYY")
                                : "-"}
                              {/* {String(d?.toDate)?.substring(0, 10)} */}
                            </td>
                            <td>{formatToCurrency(d.cost?.toFixed(2))}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Grid>
              <Grid size={{ sm: 4 }}>
                  <Button
                    onClick={(e) => setOpen(false)}
                    className="bg-light text-primary"
                  >
                    Cancel
                  </Button>
                </Grid>
            </Grid>
          </Fragment>
        </DialogContent>
      </Dialog>
    </>
  );
};

const mapStateToProps = (state) => ({});
export default connect(mapStateToProps, {})(Cost);
