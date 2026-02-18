import { useState, useEffect } from "react";
import { BASEURL } from "../utils/BaseUrl";

const LOGIN_ROUTE = "/login";
const useFetch = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchData = async ({
    endpoint,
    method = "POST",
    body = null,
    headers = {},
  }) => {
    setLoading(true);
    setError(null);

    const token = localStorage.getItem("token");
    const isFormData = body instanceof FormData;

    const finalHeaders = {
      ...headers,
    };

    // Only set Content-Type for non-FormData requests
    if (!isFormData) {
      finalHeaders["Content-Type"] = "application/json";
    }

    if (token) {
      finalHeaders["Authorization"] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(`${BASEURL}${endpoint}`, {
        method,
        headers: finalHeaders,
        body: body ? (isFormData ? body : JSON.stringify(body)) : null,
      });

      if (response.status === 401) {
        window.location.href = LOGIN_ROUTE;
        return null;
      }

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Something went wrong");
      }

      setData(result);
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  return { data, error, loading, fetchData };
};

export default useFetch;
